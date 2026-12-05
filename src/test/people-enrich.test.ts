// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { parser } from "@/lib/plex/plex-client";
import {
    PEOPLE_BACKOFF_BASE_MS, PEOPLE_BACKOFF_MAX_MS, backoffDelayMs, selectEnrichCandidates,
} from "@/lib/library/people-enrich-queue";
import {
    PEOPLE_CONCURRENCY, PEOPLE_MAX_CONSECUTIVE_FAILURES, PEOPLE_SPACING_MS, enrichServerPeople, type MetadataFetcher,
} from "@/lib/library/people-enrich";

const SERVER = { id: "srv-a", name: "Alpha", baseUrl: "http://alpha.local:32400", token: "t" };
const NOW = Date.UTC(2026, 6, 20);

const item = (ratingKey: string, opts: { mediaId?: number; addedAt?: number; updatedAt?: number | null; type?: string } = {}) =>
    db.prepare(
        `INSERT INTO library_items (serverId, ratingKey, sectionKey, mediaId, type, title, addedAt, plexUpdatedAt, syncedAt)
         VALUES ('srv-a', ?, '1', ?, ?, 't', ?, ?, 0)`
    ).run(ratingKey, opts.mediaId ?? null, opts.type ?? "movie", opts.addedAt ?? 0, opts.updatedAt === undefined ? 1000 : opts.updatedAt);

const metadata = (name: string) =>
    parser.parse(`<MediaContainer><Video><Role tag="${name}" role="Lead"/></Video></MediaContainer>`).MediaContainer.Video;

const state = (ratingKey: string) =>
    db.prepare("SELECT peopleFetchedFor, peopleAttempts, peopleRetryAt FROM library_items WHERE ratingKey = ?").get(ratingKey) as {
        peopleFetchedFor: number | null; peopleAttempts: number; peopleRetryAt: number | null;
    };

/** Deterministic clock: sleeping advances it. */
const fakeClock = () => {
    let t = NOW;
    return { now: () => t, sleep: async (ms: number) => { t += ms; } };
};

beforeEach(() => {
    for (const t of ["library_items", "library_item_people", "activity_history", "media_items"]) db.prepare(`DELETE FROM ${t}`).run();
});

describe("people enrich queue", () => {
    it("puts played titles first, then newest additions, and skips music/episodes", () => {
        db.prepare(`INSERT INTO media_items (id, type, title, createdAt, updatedAt) VALUES (7, 'show', 'S', 'x', 'x'), (8, 'episode', 'E', 'x', 'x')`).run();
        db.prepare("UPDATE media_items SET showMediaId = 7 WHERE id = 8").run();
        db.prepare(
            `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration, mediaId)
             VALUES ('h1', 'srv-a', 'u', 'u', 'E', 'e', 0, 1, 1, 8)`
        ).run();
        item("new", { addedAt: 900 });
        item("old", { addedAt: 100 });
        item("played-show", { mediaId: 7, addedAt: 1, type: "show" });
        item("artist", { type: "artist" });
        expect(selectEnrichCandidates("srv-a", NOW).map((c) => c.ratingKey)).toEqual(["played-show", "new", "old"]);
        expect(selectEnrichCandidates("srv-a", NOW, 1)).toHaveLength(1);
    });

    it("re-queues an item when Plex's updatedAt moves past what was fetched", async () => {
        item("a");
        item("no-date", { updatedAt: null });
        await enrichServerPeople(SERVER, { ...fakeClock(), fetchMetadata: async () => metadata("X") });
        expect(selectEnrichCandidates("srv-a", NOW)).toEqual([]);
        expect(state("no-date").peopleFetchedFor).toBe(0);
        db.prepare("UPDATE library_items SET plexUpdatedAt = 2000 WHERE ratingKey = 'a'").run();
        expect(selectEnrichCandidates("srv-a", NOW).map((c) => c.ratingKey)).toEqual(["a"]);
    });

    it("backs off exponentially up to a day", () => {
        expect(backoffDelayMs(1)).toBe(PEOPLE_BACKOFF_BASE_MS);
        expect(backoffDelayMs(2)).toBe(2 * PEOPLE_BACKOFF_BASE_MS);
        expect(backoffDelayMs(3)).toBe(4 * PEOPLE_BACKOFF_BASE_MS);
        expect(backoffDelayMs(50)).toBe(PEOPLE_BACKOFF_MAX_MS);
    });
});

describe("enrichServerPeople", () => {
    it("stores metadata credits and clears the backoff", async () => {
        item("a");
        db.prepare("UPDATE library_items SET peopleAttempts = 2 WHERE ratingKey = 'a'").run();
        const result = await enrichServerPeople(SERVER, { ...fakeClock(), fetchMetadata: async () => metadata("Amy Adams") });
        expect(result).toEqual({ attempted: 1, fetched: 1, failed: 0, aborted: false });
        expect(db.prepare("SELECT name, character, source FROM library_item_people").all()).toEqual([
            { name: "Amy Adams", character: "Lead", source: "metadata" },
        ]);
        expect(state("a")).toEqual({ peopleFetchedFor: 1000, peopleAttempts: 0, peopleRetryAt: null });
    });

    it("backs a failing item off and skips it until the retry time", async () => {
        item("a");
        const clock = fakeClock();
        await enrichServerPeople(SERVER, { ...clock, fetchMetadata: async () => { throw new Error("500"); } });
        expect(state("a")).toMatchObject({ peopleAttempts: 1, peopleRetryAt: NOW + PEOPLE_BACKOFF_BASE_MS, peopleFetchedFor: null });
        expect(selectEnrichCandidates("srv-a", NOW)).toEqual([]);
        expect(selectEnrichCandidates("srv-a", NOW + PEOPLE_BACKOFF_BASE_MS)).toHaveLength(1);
    });

    it("stops the server's run after consecutive failures and leaves untried items alone", async () => {
        for (let i = 0; i < 20; i++) item(`i${String(i).padStart(2, "0")}`, { addedAt: 100 - i });
        const fetchMetadata = vi.fn<MetadataFetcher>(async () => { throw new Error("down"); });
        const result = await enrichServerPeople(SERVER, { ...fakeClock(), fetchMetadata });
        expect(result.aborted).toBe(true);
        // Workers already past their slot may finish; nothing beyond the in-flight window starts.
        expect(result.attempted).toBeLessThanOrEqual(PEOPLE_MAX_CONSECUTIVE_FAILURES + PEOPLE_CONCURRENCY - 1);
        const untouched = db.prepare("SELECT COUNT(*) AS n FROM library_items WHERE peopleAttempts = 0").get() as { n: number };
        expect(untouched.n).toBe(20 - result.attempted);
    });

    it("resets the failure streak on success", async () => {
        for (let i = 0; i < 12; i++) item(`i${String(i).padStart(2, "0")}`, { addedAt: 100 - i });
        let call = 0;
        const result = await enrichServerPeople(SERVER, {
            ...fakeClock(),
            fetchMetadata: async () => {
                call += 1;
                if (call % 4 === 0) return metadata("Ok");
                throw new Error("flaky");
            },
        });
        expect(result).toMatchObject({ attempted: 12, fetched: 3, failed: 9, aborted: false });
    });

    it("keeps request starts spaced and at most PEOPLE_CONCURRENCY in flight", async () => {
        // Real timers: the spacing is a wall-clock property.
        const ITEMS = 4;
        const TIMER_JITTER_MS = 5;
        for (let i = 0; i < ITEMS; i++) item(`i${i}`);
        const starts: number[] = [];
        let inFlight = 0;
        let maxInFlight = 0;
        await enrichServerPeople(SERVER, {
            fetchMetadata: async () => {
                starts.push(Date.now());
                inFlight += 1;
                maxInFlight = Math.max(maxInFlight, inFlight);
                await new Promise((r) => setTimeout(r, 4 * PEOPLE_SPACING_MS));
                inFlight -= 1;
                return metadata("A");
            },
        });
        expect(starts).toHaveLength(ITEMS);
        expect(maxInFlight).toBe(PEOPLE_CONCURRENCY);
        for (let i = 1; i < starts.length; i++) {
            expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(PEOPLE_SPACING_MS - TIMER_JITTER_MS);
        }
    });
});
