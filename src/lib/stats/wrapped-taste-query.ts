import { db } from "../db";
import { Logger } from "../logger";
import { STATS_CACHE_TTL_MS, buildStatsKey, getCachedStats } from "./stats-cache";
import type { TasteProfile } from "./wrapped-taste";
import { PLAY_KEY, QUALIFIED, SECONDS, TITLE_ID, serverClause, wrappedWhere, yearBounds, type WrappedWhere } from "./wrapped-sql";

/**
 * Raw taste data for one year inside one effective scope: per user, qualified
 * plays, genre seconds and title seconds. Only this consent-free matrix is
 * cached (keyed by year + effective scope + mode) — consent and masking are
 * applied per request in wrapped-taste-service.ts, so a consent change takes
 * effect immediately.
 */

/** Below this a user is neither matched nor a candidate (too little signal). */
export const MIN_TASTE_PLAYS = 10;
const GENRE_TABLE = "library_item_genres";
/** Unattributed rows (imports, legacy) have no account to match — and a NULL id would break the sort. */
const HAS_USER = "h.userId IS NOT NULL";

export type TasteMatrix = { profiles: TasteProfile[] };

type PlaysRow = { userId: string; plays: number };
type ValueRow = { userId: string; key: string | number; seconds: number };

const userPlays = ({ where, args }: WrappedWhere): PlaysRow[] =>
    db.prepare(`
        SELECT h.userId AS userId, COUNT(DISTINCT CASE WHEN ${QUALIFIED} THEN ${PLAY_KEY} END) AS plays
        FROM activity_history h
        WHERE ${where} AND ${HAS_USER}
        GROUP BY h.userId
    `).all(...args) as PlaysRow[];

const USER_TITLES_CTE = (where: string) => `
    ut AS (
        SELECT h.userId AS userId, ${TITLE_ID} AS tid, SUM(${SECONDS}) AS seconds
        FROM activity_history h JOIN media_items m ON m.id = h.mediaId
        WHERE ${where} AND ${QUALIFIED} AND ${HAS_USER}
        GROUP BY h.userId, tid
    )`;

const userTitles = ({ where, args }: WrappedWhere): ValueRow[] =>
    db.prepare(`WITH ${USER_TITLES_CTE(where)} SELECT userId, tid AS key, COALESCE(seconds, 0) AS seconds FROM ut`)
        .all(...args) as ValueRow[];

/** Genre seconds per user. A title on two servers counts once (DISTINCT tid/genre pairs). */
const userGenres = ({ where, args }: WrappedWhere, allowedServerIds: string[] | undefined): ValueRow[] => {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(GENRE_TABLE)) return [];
    const scope = serverClause("li.serverId", allowedServerIds);
    try {
        return db.prepare(`
            WITH ${USER_TITLES_CTE(where)},
            tg AS (
                SELECT DISTINCT li.mediaId AS tid, g.genre AS genre
                FROM library_items li
                JOIN ${GENRE_TABLE} g ON g.serverId = li.serverId AND g.ratingKey = li.ratingKey
                WHERE li.mediaId IN (SELECT tid FROM ut)${scope.where}
            )
            SELECT ut.userId AS userId, tg.genre AS key, SUM(COALESCE(ut.seconds, 0)) AS seconds
            FROM ut JOIN tg ON tg.tid = ut.tid
            GROUP BY ut.userId, tg.genre
        `).all(...args, ...scope.args) as ValueRow[];
    } catch (e) {
        // A genre schema other than v18's (shared volume with another build): match on titles only.
        Logger.error("[Wrapped] Taste genre query failed:", e);
        return [];
    }
};

const buildMatrix = (year: number, allowedServerIds: string[] | undefined): TasteMatrix => {
    const { since, until } = yearBounds(year);
    const filter = wrappedWhere(since, until, allowedServerIds);
    const profiles = new Map<string, TasteProfile>();
    for (const row of userPlays(filter)) {
        profiles.set(row.userId, { userId: row.userId, plays: row.plays, genres: {}, titles: {} });
    }
    for (const row of userTitles(filter)) {
        const profile = profiles.get(row.userId);
        if (profile) profile.titles[String(row.key)] = row.seconds;
    }
    for (const row of userGenres(filter, allowedServerIds)) {
        const profile = profiles.get(row.userId);
        if (profile) profile.genres[String(row.key)] = row.seconds;
    }
    return { profiles: [...profiles.values()].sort((a, b) => a.userId.localeCompare(b.userId)) };
};

/** `cacheKey` is the effective scope + mode from resolveWrappedScope. */
export const getTasteMatrix = (year: number, allowedServerIds: string[] | undefined, cacheKey: string): TasteMatrix =>
    getCachedStats(buildStatsKey("wrapped-taste", { year, scope: cacheKey }), STATS_CACHE_TTL_MS, () =>
        buildMatrix(year, allowedServerIds),
    );

/** Display titles for canonical title ids (only ever called for named↔named matches). */
export const getTitleNames = (ids: string[]): Map<string, string> => {
    const numeric = ids.map(Number).filter((id) => Number.isInteger(id));
    if (numeric.length === 0) return new Map();
    const rows = db.prepare(`SELECT id, title FROM media_items WHERE id IN (${numeric.map(() => "?").join(",")})`)
        .all(...numeric) as { id: number; title: string }[];
    return new Map(rows.map((r) => [String(r.id), r.title]));
};
