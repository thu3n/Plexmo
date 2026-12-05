import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { clearStatsCache } from "@/lib/stats/stats-cache";
import { getWrapped } from "@/lib/stats/wrapped";
import { getWrappedServerSummary } from "@/lib/stats/wrapped-server";
import { yearBounds } from "@/lib/stats/wrapped-sql";

const HOUR = 3600;
let seq = 0;

const media = (id: number, type: string, title: string, year: number | null, showMediaId: number | null = null) =>
    db.prepare(
        `INSERT INTO media_items (id, type, title, year, showMediaId, seasonNumber, episodeNumber, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, '2026-01-01', '2026-01-01')`
    ).run(id, type, title, year, showMediaId, showMediaId ? 1 : null, showMediaId ? id : null);

const play = (userId: string, mediaId: number, at: Date, opts: { seconds?: number; percent?: number; serverId?: string } = {}) => {
    const seconds = opts.seconds ?? 2 * HOUR;
    const start = at.getTime();
    db.prepare(
        `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration,
            play_duration, percent_complete, mediaId)
         VALUES (?, ?, ?, ?, 'History title', ?, ?, ?, ?, ?, ?, ?)`
    ).run(`rw-${seq++}`, opts.serverId ?? "srv-a", userId, userId, String(mediaId), start, start + seconds * 1000,
        seconds, seconds, opts.percent ?? 95, mediaId);
};

const libraryItem = (mediaId: number, ratingKey: string, serverId = "srv-a") =>
    db.prepare(
        `INSERT INTO library_items (serverId, ratingKey, sectionKey, mediaId, type, title, syncedAt)
         VALUES (?, ?, '1', ?, 'movie', 'x', 0)`
    ).run(serverId, ratingKey, mediaId);

const person = (serverId: string, ratingKey: string, kind: string, name: string, ordinal: number, thumb: string | null = null) =>
    db.prepare(
        `INSERT INTO library_item_people (serverId, ratingKey, kind, personKey, name, thumb, ordinal, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'metadata')`
    ).run(serverId, ratingKey, kind, `name:${name.toLowerCase()}`, name, thumb, ordinal);

const wrap = (userId = "u1", year = 2026, now = new Date(2027, 1, 1).getTime(), allowedServerIds?: string[]) =>
    getWrapped({ userId, year, now, allowedServerIds });

beforeEach(() => {
    seq = 0;
    clearStatsCache();
    for (const t of ["activity_history", "media_items", "library_items", "library_item_people", "library_item_genres"]) {
        db.prepare(`DELETE FROM ${t}`).run();
    }
    media(1, "movie", "Casablanca", 1942);
    media(2, "movie", "Dune", 2021);
    media(3, "movie", "Heat", 1995);
    media(4, "movie", "Alien", 1979);
    media(5, "movie", "Arrival", 2016);
});

describe("longest streak", () => {
    it("counts only this year's days of a streak that started in December", () => {
        for (let d = 28; d <= 31; d++) play("u1", 2, new Date(2025, 11, d, 20));
        for (let d = 1; d <= 3; d++) play("u1", 2, new Date(2026, 0, d, 20));
        expect(wrap().longestStreak).toEqual({ days: 3, start: "2026-01-01", end: "2026-01-03" });
        expect(wrap("u1", 2025).longestStreak).toEqual({ days: 4, start: "2025-12-28", end: "2025-12-31" });
    });

    it("skips days without a qualified play and keeps the first of equal runs", () => {
        play("u1", 2, new Date(2026, 3, 1, 20));
        play("u1", 2, new Date(2026, 3, 2, 20), { seconds: 60, percent: 2 }); // breaks the run
        play("u1", 2, new Date(2026, 3, 3, 20));
        expect(wrap().longestStreak).toEqual({ days: 1, start: "2026-04-01", end: "2026-04-01" });
    });

    it("is null for a year without plays", () => {
        expect(wrap().longestStreak).toBeNull();
    });
});

describe("weekday", () => {
    it("buckets by local weekday with Sunday at index 0", () => {
        play("u1", 2, new Date(2026, 2, 15, 20)); // Sunday
        play("u1", 3, new Date(2026, 2, 21, 20), { seconds: HOUR }); // Saturday
        const { weekday } = wrap();
        expect(weekday.plays).toEqual([1, 0, 0, 0, 0, 0, 1]);
        expect(weekday.seconds[0]).toBe(2 * HOUR);
        expect(weekday.seconds[6]).toBe(HOUR);
    });
});

describe("history across years", () => {
    it("reports the first-ever qualified play up to the recapped year", () => {
        play("u1", 3, new Date(2024, 5, 1, 20), { seconds: 30, percent: 1 }); // not qualified
        play("u1", 4, new Date(2024, 6, 1, 20));
        play("u1", 2, new Date(2026, 0, 5, 20));
        expect(wrap().firstPlay).toMatchObject({ title: "Alien", mediaId: 4, startTime: new Date(2024, 6, 1, 20).getTime() });
        expect(wrap("u1", 2023).firstPlay).toBeNull();
    });

    it("compares whole years for a past year", () => {
        play("u1", 2, new Date(2025, 2, 1, 20), { seconds: 2 * HOUR });
        play("u1", 2, new Date(2026, 2, 1, 20), { seconds: 3 * HOUR });
        expect(wrap().yoy).toEqual({ prevSeconds: 2 * HOUR, prevPlays: 1, deltaPct: 50, basis: "full" });
        expect(wrap("u1", 2025).yoy).toBeNull();
    });

    it("compares year-to-date during the running year", () => {
        play("u1", 2, new Date(2025, 1, 1, 20), { seconds: HOUR });
        play("u1", 3, new Date(2025, 8, 1, 20), { seconds: 5 * HOUR }); // after "today" last year
        play("u1", 2, new Date(2026, 1, 1, 20), { seconds: 2 * HOUR });
        const yoy = wrap("u1", 2026, new Date(2026, 5, 1).getTime()).yoy;
        expect(yoy).toEqual({ prevSeconds: HOUR, prevPlays: 1, deltaPct: 100, basis: "ytd" });
    });

    it("counts discoveries as titles never played before this year", () => {
        play("u1", 2, new Date(2025, 2, 1, 20));
        play("u1", 2, new Date(2026, 2, 1, 20));
        play("u1", 3, new Date(2026, 2, 2, 20), { seconds: HOUR });
        play("u1", 5, new Date(2026, 2, 3, 20), { seconds: 3 * HOUR });
        const { discoveries } = wrap();
        expect(discoveries.count).toBe(2);
        expect(discoveries.titles.map((t) => t.title)).toEqual(["Arrival", "Heat"]);
    });
});

describe("unique", () => {
    it("lists titles only this user watched, and none on a one-viewer scope", () => {
        play("u1", 2, new Date(2026, 2, 1, 20));
        play("u1", 3, new Date(2026, 2, 2, 20));
        expect(wrap().onlyYou).toEqual([]); // nobody else watched anything
        clearStatsCache();
        play("u2", 2, new Date(2026, 4, 1, 20));
        expect(wrap().onlyYou.map((t) => t.title)).toEqual(["Heat"]);
    });

    it("picks the favourite decade by plays with its share", () => {
        play("u1", 3, new Date(2026, 2, 1, 20));
        play("u1", 3, new Date(2026, 2, 2, 20));
        play("u1", 4, new Date(2026, 2, 3, 20));
        play("u1", 2, new Date(2026, 2, 4, 20));
        expect(wrap().favouriteDecade).toMatchObject({ decade: 1990, share: 0.5, titles: [{ title: "Heat" }] });
    });

    it("has no favourite decade with too few dated plays", () => {
        play("u1", 3, new Date(2026, 2, 1, 20));
        expect(wrap().favouriteDecade).toBeNull();
    });
});

describe("server summary", () => {
    it("aggregates the scope's year and the user's share without names", () => {
        play("u1", 2, new Date(2026, 2, 1, 20), { seconds: HOUR });
        play("u2", 2, new Date(2026, 2, 1, 21), { seconds: 3 * HOUR });
        play("u2", 3, new Date(2026, 2, 2, 21), { seconds: HOUR, serverId: "srv-b" });
        const { since, until } = yearBounds(2026);
        const a = getWrappedServerSummary(HOUR, since, until, ["srv-a"], "srv-a|per_server");
        expect(a).toMatchObject({ seconds: 4 * HOUR, plays: 2, activeUsers: 2, userSharePct: 25, topTitle: { title: "Dune", plays: 2 } });
        expect(JSON.stringify(a)).not.toContain("u2");
        expect(getWrappedServerSummary(0, since, until, ["srv-x"], "srv-x|per_server")).toBeNull();
    });
});

describe("cast", () => {
    it("is null until people are known", () => {
        play("u1", 2, new Date(2026, 2, 1, 20));
        expect(wrap().cast).toBeNull();
    });

    it("ranks people by titles, counting a title on two servers once", () => {
        libraryItem(2, "rk-2");
        libraryItem(2, "rk-2b", "srv-b");
        libraryItem(5, "rk-5");
        person("srv-a", "rk-2", "director", "Denis Villeneuve", 0);
        person("srv-b", "rk-2b", "director", "Denis Villeneuve", 0);
        person("srv-a", "rk-5", "director", "Denis Villeneuve", 0);
        person("srv-a", "rk-2", "actor", "Timothée Chalamet", 0, "https://metadata-static.plex.tv/a.jpg");
        person("srv-a", "rk-5", "actor", "Amy Adams", 0);
        play("u1", 2, new Date(2026, 2, 1, 20), { seconds: 3 * HOUR });
        play("u1", 5, new Date(2026, 2, 2, 20), { seconds: 2 * HOUR });
        const cast = wrap().cast;
        expect(cast?.directors).toEqual([{ name: "Denis Villeneuve", titles: 2, seconds: 5 * HOUR, thumb: null }]);
        expect(cast?.actors.map((a) => a.name)).toEqual(["Timothée Chalamet", "Amy Adams"]);
        expect(cast?.actors[0].thumb).toBe("https://metadata-static.plex.tv/a.jpg");
    });
});

describe("personality", () => {
    it("is null below the play minimum and set above it", () => {
        for (let i = 0; i < 9; i++) play("u1", 2, new Date(2026, 2, 1 + i, 23));
        expect(wrap().personality).toBeNull();
        play("u1", 2, new Date(2026, 2, 20, 23));
        expect(wrap().personality?.id).toBe("night_owl");
    });
});
