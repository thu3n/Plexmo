import { describe, expect, it } from "vitest";
import { STORY_ORDER, buildStoryCards, MIN_RANKED_PLAYS } from "@/features/wrapped/lib/story-cards";
import { CARD_REGISTRY } from "@/features/wrapped/lib/card-registry";
import { PERSONALITY_COPY } from "@/features/wrapped/lib/personality-copy";
import { rewindRedirectPath, showServerPicker, formatDeltaPct, initials, castPortraitUrl } from "@/features/wrapped/lib/rewind-format";
import { BINGE_CAPTION, BINGE_DEFINITION } from "@/lib/binge-copy";
import { BINGE_GAP_MS, MIN_BINGE_EPISODES } from "@/lib/stats/viewing-behaviour-constants";
import { PERSONALITY_RULES, type PersonalityId } from "@/lib/stats/wrapped-personality";
import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";

const title = (mediaId: number) => ({ mediaId, title: `T${mediaId}`, year: 1994, plays: 2, seconds: 3600, thumb: null });

const full = (over: Partial<WrappedData> = {}): WrappedData => ({
    userId: "u1",
    userName: "Alice",
    year: 2026,
    totals: { plays: 40, seconds: 360_000, activeDays: 20, titles: 12 },
    topMovies: [title(1)],
    topShows: [title(2)],
    longestBinge: { showMediaId: 2, showTitle: "T2", episodes: 4, seconds: 9000, startedAt: 0, endedAt: 1, thumb: null },
    busiestDay: { date: "2026-03-14", seconds: 18_000, plays: 6 },
    busiestMonth: { month: 3, seconds: 90_000 },
    favouriteHour: { hour: 21, plays: 10 },
    monthlySeconds: Array(12).fill(1),
    hourlyPlays: Array(24).fill(1),
    devices: [{ name: "Apple TV", plays: 20, seconds: 300_000 }],
    genres: [{ genre: "Drama", plays: 12 }],
    rank: { position: 1, of: 5 },
    longestStreak: { days: 9, start: "2026-02-01", end: "2026-02-09" },
    weekday: { plays: [1, 2, 3, 4, 5, 6, 7], seconds: [1, 2, 3, 4, 5, 6, 7] },
    firstPlay: { title: "T9", startTime: 0, thumb: null, mediaId: 9 },
    yoy: { prevSeconds: 100_000, prevPlays: 20, deltaPct: 20, basis: "full" },
    onlyYou: [title(3)],
    favouriteDecade: { decade: 1990, share: 0.4, titles: [title(4)] },
    discoveries: { count: 3, titles: [title(5)] },
    personality: { id: "night_owl", strength: 0.8, secondary: null, evidence: [] },
    cast: { directors: [{ name: "Jane Doe", titles: 2, seconds: 7200, thumb: null }], actors: [] },
    ...over,
});

const summary: WrappedServerSummary = { seconds: 1_000_000, plays: 400, activeUsers: 6, topTitle: null, userSharePct: 12.5 };

describe("buildStoryCards", () => {
    it("orders every card with data; taste only when the feature is on", () => {
        const cards = buildStoryCards({ data: full(), serverSummary: summary });
        expect(cards).toEqual(STORY_ORDER.filter((k) => k !== "taste"));
        const withTaste = buildStoryCards({ data: full(), serverSummary: summary, features: { tasteMatch: true, sharing: false } });
        expect(withTaste).toEqual([...STORY_ORDER]);
    });

    it("gives an empty year only intro and outro", () => {
        const cards = buildStoryCards({ data: full({ totals: { plays: 0, seconds: 0, activeDays: 0, titles: 0 } }), serverSummary: summary });
        expect(cards).toEqual(["intro", "outro"]);
    });

    it("skips rankings and comparisons in thin years", () => {
        const cards = buildStoryCards({
            data: full({ totals: { plays: MIN_RANKED_PLAYS - 1, seconds: 3600, activeDays: 2, titles: 2 } }),
            serverSummary: summary,
        });
        for (const skipped of ["shows", "movies", "people", "decade", "onlyYou", "yoy", "genres", "serverYear"]) {
            expect(cards).not.toContain(skipped);
        }
        expect(cards).toContain("streak");
        expect(cards).toContain("personality");
    });

    it("skips cards without data", () => {
        const cards = buildStoryCards({
            data: full({
                onlyYou: [],
                longestStreak: { days: 1, start: "2026-01-01", end: "2026-01-01" },
                yoy: { prevSeconds: 0, prevPlays: 0, deltaPct: null, basis: "ytd" },
                cast: { directors: [], actors: [] },
                weekday: { plays: Array(7).fill(0), seconds: Array(7).fill(0) },
            }),
            serverSummary: { ...summary, activeUsers: 1 },
        });
        for (const skipped of ["onlyYou", "streak", "yoy", "people", "weekday", "serverYear"]) {
            expect(cards).not.toContain(skipped);
        }
    });

    it("has a registry entry with a title for every key", () => {
        for (const key of STORY_ORDER) expect(CARD_REGISTRY[key].title.length).toBeGreaterThan(0);
    });
});

describe("personality copy", () => {
    it("covers every PersonalityId the backend can return", () => {
        const ids: PersonalityId[] = [...PERSONALITY_RULES.map((r) => r.id), "all_rounder"];
        for (const id of ids) {
            expect(PERSONALITY_COPY[id].name).toMatch(/^The /);
            expect(PERSONALITY_COPY[id].blurb.length).toBeGreaterThan(10);
        }
        expect(Object.keys(PERSONALITY_COPY).sort()).toEqual([...ids].sort());
    });
});

describe("binge explainer copy", () => {
    it("matches the shared constants", () => {
        expect(MIN_BINGE_EPISODES).toBe(3);
        expect(BINGE_GAP_MS).toBe(30 * 60_000);
        expect(BINGE_DEFINITION).toBe(
            "A binge is 3 or more episodes of the same show in a row, each started within 30 minutes of the last one ending.",
        );
        expect(BINGE_CAPTION).toContain(`within ${BINGE_GAP_MS / 60_000} min of the last one ending`);
    });
});

describe("rewind helpers", () => {
    it("redirects /rewind to /wrapped keeping the query", () => {
        expect(rewindRedirectPath({})).toBe("/wrapped");
        expect(rewindRedirectPath({ year: "2025", user: "a b", tag: ["x", "y"], skip: undefined })).toBe(
            "/wrapped?year=2025&user=a+b&tag=x&tag=y",
        );
    });

    it("shows the server picker only for per-server scope with a choice", () => {
        const servers = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
        expect(showServerPicker(null)).toBe(false);
        expect(showServerPicker({ mode: "combined", serverId: null, servers })).toBe(false);
        expect(showServerPicker({ mode: "per_server", serverId: "a", servers: servers.slice(0, 1) })).toBe(false);
        expect(showServerPicker({ mode: "per_server", serverId: "a", servers })).toBe(true);
    });

    it("formats deltas, initials and proxied portraits", () => {
        expect(formatDeltaPct(23)).toBe("+23%");
        expect(formatDeltaPct(-8)).toBe("\u22128%");
        expect(initials("Christopher Nolan")).toBe("CN");
        expect(initials("")).toBe("?");
        expect(castPortraitUrl(null)).toBeNull();
        expect(castPortraitUrl("http://plex.tv/x.jpg")).toBeNull();
        expect(castPortraitUrl("https://metadata-static.plex.tv/p.jpg")).toBe(
            "/api/image?path=https%3A%2F%2Fmetadata-static.plex.tv%2Fp.jpg",
        );
    });
});
