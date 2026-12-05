import { db } from "../db";
import { STATS_CACHE_TTL_MS, buildStatsKey, getCachedStats } from "./stats-cache";
import { PLAY_KEY, QUALIFIED, SECONDS, TITLE_ID, serverClause, type WrappedWhere } from "./wrapped-sql";
import { titlesWithThumbs, type TitleRow, type WrappedTitle } from "./wrapped-titles";

/**
 * What sets one user's year apart: titles nobody else in the scope watched
 * ("only you") and the release decade they watched most. Viewer counts per
 * title are a year-wide aggregate over every user, cached per scope.
 */

const ONLY_YOU_TITLES = 5;
const DECADE_TITLES = 3;
/** Fewer viewers than this makes "only you" meaningless (everything would be). */
const MIN_SCOPE_VIEWERS = 2;
/** Below this many dated plays a "favourite decade" is noise. */
const MIN_DECADE_PLAYS = 3;
const DECADE = 10;
const SHARE_DECIMALS = 100;

export type WrappedDecade = { decade: number; share: number; titles: WrappedTitle[] };

type TitleViewers = { users: number; viewers: Record<number, number> };

/** Viewers per canonical title in the year+scope. `scopeKey` must encode the effective scope and mode. */
const getTitleViewers = (since: number, until: number, allowedServerIds: string[] | undefined, scopeKey: string): TitleViewers =>
    getCachedStats(buildStatsKey("wrapped-title-viewers", { since, until, scope: scopeKey }), STATS_CACHE_TTL_MS, () => {
        const scope = serverClause("h.serverId", allowedServerIds);
        const args = [since, until, ...scope.args];
        const users = db.prepare(`
            SELECT COUNT(DISTINCT h.userId) AS n FROM activity_history h
            WHERE h.startTime >= ? AND h.startTime < ? AND h.userId IS NOT NULL AND ${QUALIFIED}${scope.where}
        `).get(...args) as { n: number };
        const rows = db.prepare(`
            SELECT ${TITLE_ID} AS tid, COUNT(DISTINCT h.userId) AS viewers
            FROM activity_history h JOIN media_items m ON m.id = h.mediaId
            WHERE h.startTime >= ? AND h.startTime < ? AND h.userId IS NOT NULL AND ${QUALIFIED}${scope.where}
            GROUP BY tid
        `).all(...args) as { tid: number; viewers: number }[];
        const viewers: Record<number, number> = {};
        for (const r of rows) viewers[r.tid] = r.viewers;
        return { users: users.n, viewers };
    });

export type DatedTitleRow = TitleRow & { year: number | null };

/** The user's qualified titles this year with release year, most watched first — shared with the signals. */
export const getUserYearTitles = ({ where, args }: WrappedWhere): DatedTitleRow[] =>
    db.prepare(`
        SELECT ${TITLE_ID} AS mediaId, t.title AS title, t.year AS year,
               COUNT(DISTINCT ${PLAY_KEY}) AS plays, SUM(${SECONDS}) AS seconds
        FROM activity_history h
        JOIN media_items m ON m.id = h.mediaId
        JOIN media_items t ON t.id = ${TITLE_ID}
        WHERE ${where} AND ${QUALIFIED}
        GROUP BY mediaId
        ORDER BY seconds DESC, t.title
    `).all(...args) as DatedTitleRow[];

export type WrappedUnique = { onlyYou: WrappedTitle[]; favouriteDecade: WrappedDecade | null };

export const pickFavouriteDecade = (titles: DatedTitleRow[]): { decade: number; share: number; rows: DatedTitleRow[] } | null => {
    const dated = titles.filter((t) => t.year !== null && t.year > 0);
    const total = dated.reduce((sum, t) => sum + t.plays, 0);
    if (total < MIN_DECADE_PLAYS) return null;
    const byDecade = new Map<number, number>();
    for (const t of dated) {
        const decade = Math.floor((t.year as number) / DECADE) * DECADE;
        byDecade.set(decade, (byDecade.get(decade) ?? 0) + t.plays);
    }
    // Ties go to the more recent decade — deterministic and the likelier intent.
    const [decade, plays] = [...byDecade.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    const rows = dated.filter((t) => Math.floor((t.year as number) / DECADE) * DECADE === decade);
    return { decade, share: Math.round((plays / total) * SHARE_DECIMALS) / SHARE_DECIMALS, rows };
};

export const getWrappedUnique = (
    titles: DatedTitleRow[],
    since: number,
    until: number,
    allowedServerIds: string[] | undefined,
    scopeKey: string,
): WrappedUnique => {
    const { users, viewers } = getTitleViewers(since, until, allowedServerIds, scopeKey);
    const only = users < MIN_SCOPE_VIEWERS ? [] : titles.filter((t) => viewers[t.mediaId] === 1).slice(0, ONLY_YOU_TITLES);
    const decade = pickFavouriteDecade(titles);
    return {
        onlyYou: titlesWithThumbs(only, allowedServerIds),
        favouriteDecade: decade
            ? { decade: decade.decade, share: decade.share, titles: titlesWithThumbs(decade.rows.slice(0, DECADE_TITLES), allowedServerIds) }
            : null,
    };
};
