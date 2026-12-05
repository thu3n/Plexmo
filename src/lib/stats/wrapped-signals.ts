import { db } from "../db";
import { Logger } from "../logger";
import { QUALIFIED, TITLE_ID, type WrappedWhere } from "./wrapped-sql";
import type { DatedTitleRow } from "./wrapped-unique";

/**
 * Normalised behaviour signals the personality rules (wrapped-personality.ts)
 * score. Shares are 0..1 fractions; counts are raw. Built from data the
 * orchestrator already has plus three small per-user queries.
 */

const NIGHT_HOURS = [22, 23, 0, 1, 2, 3];
const MORNING_HOURS = [5, 6, 7, 8, 9];
const WEEKEND_DAYS = [0, 6];
/** A play this far into the runtime counts as finished. */
const COMPLETED_PERCENT = 90;
/** Released this many years before the recapped year or earlier = "old". */
const OLD_TITLE_AGE_YEARS = 25;
/** Released in the recapped year or the one before = "new". */
const NEW_TITLE_AGE_YEARS = 1;

export type WrappedSignals = {
    qualifiedPlays: number;
    nightShare: number;
    morningShare: number;
    weekendShare: number;
    longestBingeEpisodes: number;
    longestStreakDays: number;
    /** Finished share of qualified plays with a known completion; null when none is known. */
    completionRate: number | null;
    /** Titles started but never qualified, over all titles started. */
    samplerShare: number;
    oldShare: number;
    newShare: number;
    topGenreShare: number;
    distinctGenres: number;
};

export type SignalInputs = {
    year: number;
    filter: WrappedWhere;
    qualifiedPlays: number;
    hourlyPlays: number[];
    weekdaySeconds: number[];
    longestBingeEpisodes: number;
    longestStreakDays: number;
    titles: DatedTitleRow[];
};

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const share = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);
const pick = (values: number[], indexes: number[]): number => sum(indexes.map((i) => values[i] ?? 0));

type CompletionRow = { known: number; finished: number };
type SamplerRow = { started: number; qualified: number };
type GenreRow = { plays: number };

const completion = ({ where, args }: WrappedWhere): number | null => {
    const row = db.prepare(`
        SELECT COUNT(*) AS known,
               SUM(CASE WHEN h.percent_complete >= ${COMPLETED_PERCENT} THEN 1 ELSE 0 END) AS finished
        FROM activity_history h WHERE ${where} AND ${QUALIFIED} AND h.percent_complete IS NOT NULL
    `).get(...args) as CompletionRow;
    return row.known > 0 ? row.finished / row.known : null;
};

const sampler = ({ where, args }: WrappedWhere): number => {
    const row = db.prepare(`
        SELECT COUNT(*) AS started, SUM(q) AS qualified FROM (
            SELECT ${TITLE_ID} AS tid, MAX(CASE WHEN ${QUALIFIED} THEN 1 ELSE 0 END) AS q
            FROM activity_history h JOIN media_items m ON m.id = h.mediaId
            WHERE ${where} GROUP BY tid
        )
    `).get(...args) as SamplerRow;
    return share(row.started - (row.qualified ?? 0), row.started);
};

type GenreStats = { perGenre: number[]; tagged: number };

const GENRE_JOIN = `
    FROM activity_history h
    JOIN media_items m ON m.id = h.mediaId
    JOIN library_items li ON li.mediaId = ${TITLE_ID}
    JOIN library_item_genres g ON g.serverId = li.serverId AND g.ratingKey = li.ratingKey`;

/**
 * Plays per genre (episodes inherit their show's genres) and plays carrying
 * any genre tag — a multi-genre title must not dilute the top genre's share.
 */
const genreStats = ({ where, args }: WrappedWhere): GenreStats => {
    try {
        const rows = db.prepare(`
            SELECT COUNT(DISTINCT h.id) AS plays ${GENRE_JOIN}
            WHERE ${where} AND ${QUALIFIED}
            GROUP BY g.genre ORDER BY plays DESC
        `).all(...args) as GenreRow[];
        const tagged = db.prepare(`SELECT COUNT(DISTINCT h.id) AS plays ${GENRE_JOIN} WHERE ${where} AND ${QUALIFIED}`)
            .get(...args) as GenreRow;
        return { perGenre: rows.map((r) => r.plays), tagged: tagged.plays };
    } catch (e) {
        // Genre table missing on a DB shared with an older build — no genre signals.
        Logger.error("[Wrapped] Genre signal query failed:", e);
        return { perGenre: [], tagged: 0 };
    }
};

const releaseShares = (titles: DatedTitleRow[], year: number): { oldShare: number; newShare: number } => {
    const dated = titles.filter((t) => t.year !== null && t.year > 0);
    const total = sum(dated.map((t) => t.plays));
    const playsWhere = (test: (y: number) => boolean) => sum(dated.filter((t) => test(t.year as number)).map((t) => t.plays));
    return {
        oldShare: share(playsWhere((y) => y <= year - OLD_TITLE_AGE_YEARS), total),
        newShare: share(playsWhere((y) => y >= year - NEW_TITLE_AGE_YEARS), total),
    };
};

export const buildWrappedSignals = (input: SignalInputs): WrappedSignals => {
    const hourTotal = sum(input.hourlyPlays);
    const genres = genreStats(input.filter);
    return {
        qualifiedPlays: input.qualifiedPlays,
        nightShare: share(pick(input.hourlyPlays, NIGHT_HOURS), hourTotal),
        morningShare: share(pick(input.hourlyPlays, MORNING_HOURS), hourTotal),
        weekendShare: share(pick(input.weekdaySeconds, WEEKEND_DAYS), sum(input.weekdaySeconds)),
        longestBingeEpisodes: input.longestBingeEpisodes,
        longestStreakDays: input.longestStreakDays,
        completionRate: completion(input.filter),
        samplerShare: sampler(input.filter),
        ...releaseShares(input.titles, input.year),
        topGenreShare: share(genres.perGenre[0] ?? 0, genres.tagged),
        distinctGenres: genres.perGenre.length,
    };
};
