import { describe, expect, it } from "vitest";
import {
    BINGE_MACHINE_EPISODES,
    EXPLORER_GENRES,
    MIN_PERSONALITY_PLAYS,
    NIGHT_OWL_SHARE,
    PERSONALITY_RULES,
    STREAK_KEEPER_DAYS,
    WEEKEND_WARRIOR_SHARE,
    scorePersonality,
} from "@/lib/stats/wrapped-personality";
import type { WrappedSignals } from "@/lib/stats/wrapped-signals";

/** A profile that qualifies for nothing. */
const base: WrappedSignals = {
    qualifiedPlays: 50,
    nightShare: 0.1,
    morningShare: 0.05,
    weekendShare: 0.3,
    longestBingeEpisodes: 2,
    longestStreakDays: 3,
    completionRate: 0.6,
    samplerShare: 0.1,
    oldShare: 0.1,
    newShare: 0.2,
    topGenreShare: 0.3,
    distinctGenres: 6,
};

const score = (over: Partial<WrappedSignals>) => scorePersonality({ ...base, ...over });

describe("scorePersonality", () => {
    it("returns null below the play minimum", () => {
        expect(score({ qualifiedPlays: MIN_PERSONALITY_PLAYS - 1, nightShare: 0.9 })).toBeNull();
        expect(score({ qualifiedPlays: MIN_PERSONALITY_PLAYS })).not.toBeNull();
    });

    it("falls back to All-Rounder when nothing qualifies", () => {
        expect(score({})).toMatchObject({ id: "all_rounder", secondary: null });
    });

    it("qualifies exactly at the threshold with base strength", () => {
        expect(score({ nightShare: NIGHT_OWL_SHARE - 0.01 })?.id).toBe("all_rounder");
        expect(score({ nightShare: NIGHT_OWL_SHARE })).toMatchObject({ id: "night_owl", strength: 0.5 });
        expect(score({ longestBingeEpisodes: BINGE_MACHINE_EPISODES })?.id).toBe("binge_machine");
        expect(score({ longestStreakDays: STREAK_KEEPER_DAYS })?.id).toBe("streak_keeper");
        expect(score({ distinctGenres: EXPLORER_GENRES })?.id).toBe("explorer");
        expect(score({ weekendShare: WEEKEND_WARRIOR_SHARE })?.id).toBe("weekend_warrior");
    });

    it("caps strength at saturation", () => {
        expect(score({ nightShare: 1 })?.strength).toBe(1);
    });

    it("picks the strongest rule and names the runner-up as secondary", () => {
        const p = score({ nightShare: 0.7, longestStreakDays: STREAK_KEEPER_DAYS + 1 });
        expect(p).toMatchObject({ id: "night_owl", strength: 1, secondary: "streak_keeper" });
        expect(p?.evidence).toEqual(["nightShare:0.7", `longestStreakDays:${STREAK_KEEPER_DAYS + 1}`]);
    });

    it("ignores an unknown completion rate", () => {
        expect(score({ completionRate: null })?.id).toBe("all_rounder");
        expect(score({ completionRate: 0.95 })?.id).toBe("completionist");
    });

    it("has one rule per personality besides the fallback", () => {
        expect(new Set(PERSONALITY_RULES.map((r) => r.id)).size).toBe(11);
        for (const rule of PERSONALITY_RULES) expect(rule.saturation).toBeGreaterThan(rule.threshold);
    });
});
