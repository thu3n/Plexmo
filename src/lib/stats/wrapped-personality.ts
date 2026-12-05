import type { WrappedSignals } from "./wrapped-signals";

/**
 * Rewind personality: a pure rule table over WrappedSignals. Each rule names
 * the metric it reads, the threshold that qualifies and the value at which it
 * saturates. Strength maps threshold..saturation onto 0.5..1 so rules on
 * different scales compare fairly; the strongest wins, the runner-up is the
 * secondary. Nothing qualifies → All-Rounder. Too little data → null.
 */

export type PersonalityId =
    | "night_owl"
    | "early_bird"
    | "binge_machine"
    | "streak_keeper"
    | "completionist"
    | "sampler"
    | "time_traveller"
    | "trendsetter"
    | "genre_loyalist"
    | "explorer"
    | "weekend_warrior"
    | "all_rounder";

export type WrappedPersonality = {
    id: PersonalityId;
    strength: number;
    secondary: PersonalityId | null;
    /** Machine-readable "metric:value" pairs behind the pick, for the UI to phrase. */
    evidence: string[];
};

/** Below this many qualified plays a personality would be a guess. */
export const MIN_PERSONALITY_PLAYS = 10;

export const NIGHT_OWL_SHARE = 0.35;
export const EARLY_BIRD_SHARE = 0.25;
export const BINGE_MACHINE_EPISODES = 6;
export const STREAK_KEEPER_DAYS = 14;
export const COMPLETIONIST_RATE = 0.85;
export const SAMPLER_SHARE = 0.4;
export const TIME_TRAVELLER_SHARE = 0.4;
export const TRENDSETTER_SHARE = 0.5;
export const GENRE_LOYALIST_SHARE = 0.5;
export const EXPLORER_GENRES = 12;
/** Two weekend days are 2/7 ≈ 0.29 of a week; well above that is a pattern. */
export const WEEKEND_WARRIOR_SHARE = 0.55;

const BASE_STRENGTH = 0.5;
const ALL_ROUNDER_STRENGTH = 0.5;
const STRENGTH_DECIMALS = 100;

type Metric = keyof Omit<WrappedSignals, "qualifiedPlays">;
type Rule = { id: Exclude<PersonalityId, "all_rounder">; metric: Metric; threshold: number; saturation: number };

export const PERSONALITY_RULES: readonly Rule[] = [
    { id: "night_owl", metric: "nightShare", threshold: NIGHT_OWL_SHARE, saturation: 0.7 },
    { id: "early_bird", metric: "morningShare", threshold: EARLY_BIRD_SHARE, saturation: 0.5 },
    { id: "binge_machine", metric: "longestBingeEpisodes", threshold: BINGE_MACHINE_EPISODES, saturation: 15 },
    { id: "streak_keeper", metric: "longestStreakDays", threshold: STREAK_KEEPER_DAYS, saturation: 60 },
    { id: "completionist", metric: "completionRate", threshold: COMPLETIONIST_RATE, saturation: 1 },
    { id: "sampler", metric: "samplerShare", threshold: SAMPLER_SHARE, saturation: 0.8 },
    { id: "time_traveller", metric: "oldShare", threshold: TIME_TRAVELLER_SHARE, saturation: 0.8 },
    { id: "trendsetter", metric: "newShare", threshold: TRENDSETTER_SHARE, saturation: 0.9 },
    { id: "genre_loyalist", metric: "topGenreShare", threshold: GENRE_LOYALIST_SHARE, saturation: 0.8 },
    { id: "explorer", metric: "distinctGenres", threshold: EXPLORER_GENRES, saturation: 20 },
    { id: "weekend_warrior", metric: "weekendShare", threshold: WEEKEND_WARRIOR_SHARE, saturation: 0.8 },
];

const round = (n: number): number => Math.round(n * STRENGTH_DECIMALS) / STRENGTH_DECIMALS;

const strengthOf = (rule: Rule, value: number): number => {
    const span = rule.saturation - rule.threshold;
    const progress = span > 0 ? Math.min(1, (value - rule.threshold) / span) : 1;
    return round(BASE_STRENGTH + (1 - BASE_STRENGTH) * progress);
};

type Scored = { rule: Rule; value: number; strength: number };

export const scorePersonality = (signals: WrappedSignals): WrappedPersonality | null => {
    if (signals.qualifiedPlays < MIN_PERSONALITY_PLAYS) return null;

    const qualified: Scored[] = [];
    for (const rule of PERSONALITY_RULES) {
        const value = signals[rule.metric];
        if (value === null || value < rule.threshold) continue;
        qualified.push({ rule, value, strength: strengthOf(rule, value) });
    }
    // Stable sort keeps table order as the tie-break.
    qualified.sort((a, b) => b.strength - a.strength);

    const evidence = (s: Scored) => `${s.rule.metric}:${round(s.value)}`;
    const [first, second] = qualified;
    if (!first) {
        return { id: "all_rounder", strength: ALL_ROUNDER_STRENGTH, secondary: null, evidence: [`qualifiedPlays:${signals.qualifiedPlays}`] };
    }
    return {
        id: first.rule.id,
        strength: first.strength,
        secondary: second?.rule.id ?? null,
        evidence: second ? [evidence(first), evidence(second)] : [evidence(first)],
    };
};
