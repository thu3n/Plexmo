// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { clearStatsCache } from "@/lib/stats/stats-cache";
import { setTasteConsent } from "@/lib/stats/wrapped-consent";
import { WRAPPED_PSEUDONYM_SALT_KEY, setWrappedSharingEnabled } from "@/lib/stats/wrapped-settings";
import { getTasteMatches } from "@/lib/stats/wrapped-taste-service";
import { createShare, revokeShare, type SharePayload } from "@/lib/stats/wrapped-share";
import { TASTE_YEAR, seedIdentity, seedPlays, seedTasteCatalog } from "@/test/wrapped-taste-fixtures";

/** Regressions found in the Rewind QA pass (2026-12-05). */

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 5).getTime();
const forViewer = () => getTasteMatches({ viewerId: "v", year: TASTE_YEAR, serverIds: ["srv-a"], cacheKey: "srv-a|combined" });
const auditRows = () => (db.prepare("SELECT COUNT(*) AS n FROM wrapped_consent_events").get() as { n: number }).n;

beforeEach(() => {
    for (const t of ["activity_history", "wrapped_taste_consent", "wrapped_consent_events", "wrapped_share_links", "settings"]) {
        db.prepare(`DELETE FROM ${t}`).run();
    }
    clearStatsCache();
    seedTasteCatalog(db);
    for (const [user, titles] of [["v", [1, 2, 3]], ["a", [1, 2, 3]], ["b", [1, 3, 5]], ["c", [5, 6]], ["d", [4]]] as const) {
        seedPlays(db, user, [...titles]);
    }
    seedIdentity(db, "a", "Alice");
    seedIdentity(db, "b", "Bob");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(WRAPPED_PSEUDONYM_SALT_KEY, Buffer.alloc(32, 3).toString("hex"));
});

describe("taste match QA regressions", () => {
    it("ignores unattributed history rows instead of crashing", () => {
        db.prepare(`INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, mediaId, startTime, stopTime, duration, play_duration, percent_complete)
                    VALUES ('orphan', 'srv-a', NULL, 'ghost', 'Movie 1', 'rk1', 1, ?, ?, 3600, 3600, 100)`)
            .run(new Date(TASTE_YEAR, 1, 1).getTime(), new Date(TASTE_YEAR, 1, 1, 1).getTime());
        expect(() => forViewer()).not.toThrow();
        expect(forViewer().available).toBe(true);
    });

    it("hides nicknames that could be identified by elimination next to named rows", () => {
        setTasteConsent("v", "named");
        setTasteConsent("a", "named");
        setTasteConsent("b", "named");
        setTasteConsent("c", "excluded"); // pool: a, b (named) + d (the only nickname)
        const res = forViewer();
        expect(res.available).toBe(true);
        expect(res.matches.every((m) => m.named)).toBe(true);
        expect(res.matches.map((m) => m.label).sort()).toEqual(["Alice", "Bob"]);
    });

    it("does not write an audit row for a no-op consent change", () => {
        setTasteConsent("v", "named");
        const before = auditRows();
        setTasteConsent("v", "named");
        expect(auditRows()).toBe(before);
        setTasteConsent("v", "pseudonymous");
        expect(auditRows()).toBe(before + 1);
    });
});

describe("share link QA regressions", () => {
    const PAYLOAD: SharePayload = {
        version: 1, userName: "Viv", year: 2026, totals: { plays: 1, seconds: 1, activeDays: 1, titles: 1 },
        topShows: [], topMovies: [], topGenre: null, personality: null, longestStreakDays: null, binge: null, cast: null,
        images: [],
    };
    const create = (now: number) => {
        const res = createShare({
            accountId: "owner-1", year: 2026, serverIds: undefined, creator: { role: "owner", email: null },
            payload: PAYLOAD, expiresInDays: 7, now,
        });
        if (!res.ok) throw new Error("limit");
        return res;
    };
    const payloadOf = (id: string) =>
        (db.prepare("SELECT payloadJson FROM wrapped_share_links WHERE id = ?").get(id) as { payloadJson: string } | undefined)?.payloadJson;

    beforeEach(() => setWrappedSharingEnabled(true));

    it("drops the personal snapshot when a link is revoked", () => {
        const { id } = create(NOW);
        expect(revokeShare(id, { accountId: "owner-1", ownerLike: false }, NOW)).toBe(true);
        expect(payloadOf(id)).not.toContain("Viv");
    });

    it("purges links that have been dead for over 30 days", () => {
        const old = create(NOW - 60 * DAY); // expired 53 days ago
        create(NOW);
        expect(payloadOf(old.id)).toBeUndefined();
    });
});
