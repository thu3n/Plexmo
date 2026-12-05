// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { clearStatsCache } from "@/lib/stats/stats-cache";
import { setTasteConsent, resetAllTasteConsents, getTasteConsent, type TasteVisibility } from "@/lib/stats/wrapped-consent";
import { WRAPPED_PSEUDONYM_SALT_KEY, setWrappedTasteEnabled } from "@/lib/stats/wrapped-settings";
import { pseudonymFor } from "@/lib/stats/wrapped-pseudonym";
import { getTasteMatches, type TasteRequest } from "@/lib/stats/wrapped-taste-service";
import { TASTE_YEAR, seedIdentity, seedPlays, seedTasteCatalog } from "@/test/wrapped-taste-fixtures";

const SCOPE_A: Pick<TasteRequest, "serverIds" | "cacheKey"> = { serverIds: ["srv-a"], cacheKey: "srv-a|combined" };
const forViewer = (viewerId = "v", scope = SCOPE_A) => getTasteMatches({ viewerId, year: TASTE_YEAR, ...scope });
const SALT = Buffer.alloc(32, 3);
const labels = (viewerId = "v") => forViewer(viewerId).matches.map((m) => m.label);

beforeEach(() => {
    clearStatsCache();
    seedTasteCatalog(db);
    seedPlays(db, "v", [1, 2, 3]);
    seedPlays(db, "a", [1, 2, 3]); // perfect match
    seedPlays(db, "b", [1, 3, 5]);
    seedPlays(db, "c", [5, 6]);
    seedPlays(db, "d", [4]);
    seedPlays(db, "low", [1, 2, 3], { count: 5 }); // under the 10-play floor
    seedPlays(db, "out", [1, 2, 3], { serverId: "srv-b" }); // outside the viewer's scope
    seedIdentity(db, "a", "Alice", { thumb: "https://plex.tv/users/a/avatar" });
    seedIdentity(db, "b", "Bob");
    seedIdentity(db, "v", "Viv");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(WRAPPED_PSEUDONYM_SALT_KEY, SALT.toString("hex"));
});

describe("taste match service", () => {
    it("ranks the top 3 in scope and never offers out-of-scope or low-play users", () => {
        const res = forViewer();
        expect(res).toMatchObject({ enabled: true, available: true, consent: "unset" });
        expect(res.matches).toHaveLength(3);
        const named = res.matches.map((m) => m.named);
        expect(named).toEqual([false, false, false]);
        // Unset viewer: everyone pseudonymous, top score is the perfect match.
        expect(res.matches[0].scorePct).toBe(100);
        expect(JSON.stringify(res)).not.toMatch(/Alice|Bob|"out"|"low"/);
    });

    it("out-of-scope user is a candidate only inside their own scope", () => {
        const owner = getTasteMatches({ viewerId: "out", year: TASTE_YEAR, serverIds: ["srv-b"], cacheKey: "srv-b|combined" });
        expect(owner).toMatchObject({ available: false, reason: "pool_too_small" });
    });

    it("pseudonymous rows: score rounded to 5, ≤3 genres, no titles, no thumb", () => {
        for (const m of forViewer().matches) {
            expect(m.scorePct % 5).toBe(0);
            expect(m.sharedGenres.length).toBeLessThanOrEqual(3);
            expect(m.sharedTitles).toEqual([]);
            expect(m.thumb).toBeNull();
        }
    });

    const combos: [TasteVisibility | "unset", TasteVisibility | "unset", boolean][] = [
        ["unset", "unset", false], ["unset", "named", false], ["unset", "pseudonymous", false],
        ["named", "unset", false], ["named", "named", true], ["named", "pseudonymous", false],
        ["pseudonymous", "unset", false], ["pseudonymous", "named", false], ["pseudonymous", "pseudonymous", false],
    ];
    it.each(combos)("viewer %s × target %s → named=%s", (viewer, target, expected) => {
        if (viewer !== "unset") setTasteConsent("v", viewer);
        if (target !== "unset") setTasteConsent("a", target);
        const row = forViewer().matches[0]; // "a" is always the top match
        expect(row.named).toBe(expected);
        if (expected) {
            expect(row).toMatchObject({ label: "Alice", thumb: "https://plex.tv/users/a/avatar", scorePct: 100 });
            expect(row.sharedTitles).toEqual(["Movie 1", "Movie 2", "Movie 3"]);
        } else {
            expect(row.label).not.toBe("Alice");
            expect(row.sharedTitles).toEqual([]);
        }
    });

    it("excluded users are never candidates", () => {
        setTasteConsent("a", "excluded");
        expect(forViewer().matches.find((m) => m.scorePct === 100)).toBeUndefined();
        setTasteConsent("v", "named");
        expect(labels()).not.toContain("Alice");
        expect(labels()).not.toContain(pseudonymFor(SALT, "v", "a", TASTE_YEAR));
    });

    it("an excluded viewer gets no matches", () => {
        setTasteConsent("v", "excluded");
        expect(forViewer()).toEqual({ enabled: true, available: false, consent: "excluded", matches: [] });
    });

    it("pool below 3 others → pool_too_small", () => {
        setTasteConsent("c", "excluded");
        expect(forViewer()).toMatchObject({ available: true });
        setTasteConsent("d", "excluded");
        expect(forViewer()).toMatchObject({ available: false, reason: "pool_too_small", matches: [] });
    });

    it("viewer under 10 plays → not_enough_plays", () => {
        expect(forViewer("low")).toMatchObject({ available: false, reason: "not_enough_plays", matches: [] });
        expect(forViewer("nobody")).toMatchObject({ reason: "not_enough_plays" });
    });

    it("feature off → enabled:false, reason disabled", () => {
        setWrappedTasteEnabled(false);
        expect(forViewer()).toEqual({ enabled: false, available: false, reason: "disabled", consent: "unset", matches: [] });
    });

    it("pseudonyms are stable per viewer/year and differ between viewers", () => {
        expect(labels("v")).toEqual(labels("v"));
        const vSeesA = pseudonymFor(SALT, "v", "a", TASTE_YEAR);
        const bSeesA = pseudonymFor(SALT, "b", "a", TASTE_YEAR);
        expect(labels("v")[0]).toBe(vSeesA);
        expect(labels("b")).toContain(bSeesA);
        expect(bSeesA).not.toBe(vSeesA);
    });

    it("consent changes apply immediately despite the cached matrix", () => {
        setTasteConsent("v", "named");
        expect(forViewer().matches[0].named).toBe(false);
        setTasteConsent("a", "named");
        expect(forViewer().matches[0].named).toBe(true);
    });

    it("audits every change and supports an owner reset", () => {
        setTasteConsent("v", "named");
        setTasteConsent("v", "pseudonymous");
        expect(resetAllTasteConsents("owner")).toBe(1);
        expect(getTasteConsent("v")).toBe("unset");
        const events = db.prepare("SELECT accountId, action FROM wrapped_consent_events ORDER BY id").all();
        expect(events).toEqual([
            { accountId: "v", action: "set_named" },
            { accountId: "v", action: "set_pseudonymous" },
            { accountId: "owner", action: "reset_all" },
        ]);
    });
});
