import { buildFilter } from "./home-stats";
import { MIN_PLAY_PERCENT, MIN_PLAY_SECONDS_FALLBACK } from "./play-thresholds";

/**
 * SQL fragments shared by the Wrapped/Rewind modules (history alias `h`,
 * media alias `m`). Watch time counts every row; play counts and rankings use
 * the qualified-play gate of the statistics page. Buckets are local time.
 * Every fragment is a constant — values always travel as `?` parameters.
 */

export const QUALIFIED = `(h.percent_complete >= ${MIN_PLAY_PERCENT}
  OR (h.percent_complete IS NULL AND COALESCE(h.play_duration, h.duration) >= ${MIN_PLAY_SECONDS_FALLBACK}))`;
export const SECONDS = "COALESCE(h.play_duration, h.duration)";
export const LOCAL = (fmt: string) => `strftime('${fmt}', h.startTime / 1000, 'unixepoch', 'localtime')`;
/** One play per title per day — the same (item, day) dedupe as the stats page. */
export const PLAY_KEY = `COALESCE(CAST(h.mediaId AS TEXT), h.serverId || ':' || h.ratingKey) || ':' || ${LOCAL("%Y-%m-%d")}`;
/** PLAY_KEY across users (server-wide totals): one play per user per title per day. */
export const USER_PLAY_KEY = `h.userId || ':' || ${PLAY_KEY}`;
/** Canonical title: an episode counts as its show. Needs `JOIN media_items m ON m.id = h.mediaId`. */
export const TITLE_ID = "COALESCE(m.showMediaId, m.id)";

export type SqlArg = string | number;
export type WrappedWhere = { where: string; args: SqlArg[] };

export const yearBounds = (year: number) => ({
    since: new Date(year, 0, 1).getTime(),
    until: new Date(year + 1, 0, 1).getTime(),
});

/** One user's (or, without userId, everyone's) plays in a window inside the server scope. */
export const wrappedWhere = (
    since: number,
    until: number,
    allowedServerIds: string[] | undefined,
    userId?: string,
): WrappedWhere => buildFilter({ since, until, allowedServerIds, userId });

/** `IN (?, ?)` clause for a server allow-list; empty when unrestricted. */
export const serverClause = (column: string, allowedServerIds: string[] | undefined): WrappedWhere =>
    allowedServerIds && allowedServerIds.length > 0
        ? { where: ` AND ${column} IN (${allowedServerIds.map(() => "?").join(",")})`, args: allowedServerIds }
        : { where: "", args: [] };
