import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";

/**
 * Which story cards a Rewind shows, in order. Pure so the skip rules are
 * unit-testable; card-registry.tsx maps each key to its title and markup.
 */

export type StoryContext = {
    data: WrappedData;
    /** The scope's collective year; null when the API has none. */
    serverSummary: WrappedServerSummary | null;
    /** Opt-in features for the caller's OWN Rewind; both off when viewing someone else's. */
    features?: RewindFeatures;
    scope?: WrappedScope | null;
    /** True for the active card and its neighbours, so lazy cards can prefetch just in time. */
    isNear?: (key: StoryCardKey) => boolean;
    /** Lets a lazy card drop out of (and come back into) the story once its data arrives. */
    setCardHidden?: (key: StoryCardKey, hidden: boolean) => void;
};

export type RewindFeatures = { tasteMatch: boolean; sharing: boolean };

export const FEATURES_OFF: RewindFeatures = { tasteMatch: false, sharing: false };

/** Story order. */
export const STORY_ORDER = [
    "intro", "time", "shows", "movies", "people", "binge", "streak", "weekday", "rhythm",
    "decade", "discoveries", "firstPlay", "onlyYou", "yoy", "devices", "genres", "serverYear",
    "taste", "personality", "outro",
] as const;

export type StoryCardKey = (typeof STORY_ORDER)[number];

/** Below this many plays a ranking or comparison says more about noise than taste. */
export const MIN_RANKED_PLAYS = 5;
/** One day is not a streak. */
export const MIN_STREAK_DAYS = 2;
/** A "server year" of one viewer is just your own year again. */
export const MIN_SERVER_VIEWERS = 2;

/** Rankings and comparisons — skipped for thin years (< MIN_RANKED_PLAYS plays). */
const THIN_DATA_SKIP: ReadonlySet<StoryCardKey> = new Set<StoryCardKey>([
    "shows", "movies", "people", "decade", "onlyYou", "yoy", "genres", "serverYear",
]);

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

const HAS_DATA: Record<StoryCardKey, (ctx: StoryContext) => boolean> = {
    intro: () => true,
    time: () => true,
    shows: ({ data }) => data.topShows.length > 0,
    movies: ({ data }) => data.topMovies.length > 0,
    people: ({ data }) => !!data.cast && (data.cast.directors.length > 0 || data.cast.actors.length > 0),
    binge: ({ data }) => !!data.longestBinge,
    streak: ({ data }) => (data.longestStreak?.days ?? 0) >= MIN_STREAK_DAYS,
    weekday: ({ data }) => sum(data.weekday.plays) > 0,
    rhythm: ({ data }) => !!(data.favouriteHour || data.busiestDay),
    decade: ({ data }) => !!data.favouriteDecade && data.favouriteDecade.titles.length > 0,
    discoveries: ({ data }) => data.discoveries.count > 0,
    firstPlay: ({ data }) => !!data.firstPlay,
    onlyYou: ({ data }) => data.onlyYou.length > 0,
    yoy: ({ data }) => data.yoy?.deltaPct != null,
    devices: ({ data }) => data.devices.length > 0,
    genres: ({ data }) => !!data.genres && data.genres.length > 0,
    serverYear: ({ serverSummary }) => !!serverSummary && serverSummary.activeUsers >= MIN_SERVER_VIEWERS,
    // The card itself fetches lazily and hides when the viewer is excluded or the API says disabled.
    taste: ({ features }) => !!features?.tasteMatch,
    personality: ({ data }) => !!data.personality,
    outro: () => true,
};

/** Cards with something to say, in story order. An empty year gets only intro + outro. */
export const buildStoryCards = (ctx: StoryContext): StoryCardKey[] => {
    if (ctx.data.totals.seconds <= 0) return ["intro", "outro"];
    const thin = ctx.data.totals.plays < MIN_RANKED_PLAYS;
    return STORY_ORDER.filter((key) => !(thin && THIN_DATA_SKIP.has(key)) && HAS_DATA[key](ctx));
};

/** Above this many cards the segment bar gets too fine to read; show "6 / 18" instead. */
export const MAX_SEGMENTS = 12;
