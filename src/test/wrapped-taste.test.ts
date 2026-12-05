import { describe, expect, it } from "vitest";
import {
    GENRE_WEIGHT, TITLE_WEIGHT, genreCosine, rankTasteMatches, tasteScore, titleJaccard, type TasteProfile,
} from "@/lib/stats/wrapped-taste";
import { PSEUDONYM_ADJECTIVES, PSEUDONYM_NOUNS, pseudonymFor } from "@/lib/stats/wrapped-pseudonym";

const profile = (userId: string, genres: Record<string, number>, titles: string[]): TasteProfile => ({
    userId,
    plays: 10,
    genres,
    titles: Object.fromEntries(titles.map((t) => [t, 100])),
});

describe("taste math", () => {
    it("genre cosine: identical direction = 1, orthogonal = 0, empty = 0", () => {
        expect(genreCosine({ Drama: 2, Comedy: 1 }, { Drama: 4, Comedy: 2 })).toBeCloseTo(1);
        expect(genreCosine({ Drama: 1 }, { Horror: 1 })).toBe(0);
        expect(genreCosine({}, { Drama: 1 })).toBe(0);
        expect(genreCosine({ Drama: 1, Comedy: 1 }, { Drama: 1 })).toBeCloseTo(Math.SQRT1_2);
    });

    it("title Jaccard = |A∩B| / |A∪B|", () => {
        const set = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]));
        expect(titleJaccard(set(["1", "2", "3"]), set(["2", "3", "4"]))).toBeCloseTo(2 / 4);
        expect(titleJaccard(set([]), set([]))).toBe(0);
        expect(titleJaccard(set(["1"]), set(["1"]))).toBe(1);
    });

    it("score = 0.6 cosine + 0.4 Jaccard", () => {
        expect(GENRE_WEIGHT + TITLE_WEIGHT).toBe(1);
        const a = profile("a", { Drama: 1 }, ["1", "2"]);
        const b = profile("b", { Drama: 1, Comedy: 1 }, ["2", "3"]);
        expect(tasteScore(a, b)).toBeCloseTo(0.6 * Math.SQRT1_2 + 0.4 * (1 / 3));
        expect(tasteScore(a, a)).toBeCloseTo(1);
    });

    it("ranks the top 3, excludes the viewer, breaks ties on userId", () => {
        const viewer = profile("v", { Drama: 1 }, ["1"]);
        const ranked = rankTasteMatches(viewer, [
            viewer,
            profile("z", { Drama: 1 }, ["1"]),
            profile("y", { Drama: 1 }, ["1"]),
            profile("x", { Horror: 1 }, ["9"]),
            profile("w", { Drama: 1 }, ["2"]),
        ]);
        expect(ranked.map((m) => m.target.userId)).toEqual(["y", "z", "w"]);
        expect(ranked[0].sharedTitleIds).toEqual(["1"]);
        expect(ranked[0].sharedGenres).toEqual(["Drama"]);
    });

    it("orders shared genres by the weaker of the two shares", () => {
        const ranked = rankTasteMatches(profile("v", { Drama: 9, Comedy: 1, Horror: 5 }, []), [
            profile("t", { Drama: 1, Comedy: 9, Horror: 5 }, []),
        ]);
        expect(ranked[0].sharedGenres).toEqual(["Horror", "Comedy", "Drama"]);
    });
});

describe("pseudonyms", () => {
    const salt = Buffer.alloc(32, 7);

    it("has curated 40×40 unique word lists", () => {
        expect(new Set(PSEUDONYM_ADJECTIVES).size).toBe(40);
        expect(new Set(PSEUDONYM_NOUNS).size).toBe(40);
    });

    it("is stable per viewer + target + year", () => {
        expect(pseudonymFor(salt, "v", "t", 2026)).toBe(pseudonymFor(salt, "v", "t", 2026));
        expect(pseudonymFor(salt, "v", "t", 2026)).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    });

    it("differs between viewers and changes with the salt", () => {
        const targets = Array.from({ length: 20 }, (_, i) => `t${i}`);
        const forViewer = (viewer: string, s: Buffer = salt) => targets.map((t) => pseudonymFor(s, viewer, t, 2026)).join();
        expect(forViewer("v1")).not.toBe(forViewer("v2"));
        expect(forViewer("v1")).not.toBe(forViewer("v1", Buffer.alloc(32, 8)));
        expect(targets.map((t) => pseudonymFor(salt, "v1", t, 2026)).join())
            .not.toBe(targets.map((t) => pseudonymFor(salt, "v1", t, 2025)).join());
    });
});
