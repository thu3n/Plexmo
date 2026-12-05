import { db } from "../db";
import { STATS_CACHE_TTL_MS, buildStatsKey, getCachedStats } from "./stats-cache";
import { QUALIFIED, SECONDS, TITLE_ID, USER_PLAY_KEY, serverClause } from "./wrapped-sql";
import { titlesWithThumbs, type TitleRow, type WrappedTitle } from "./wrapped-titles";

/**
 * The scope's year as a whole — the backdrop for "your share". Aggregates
 * only: no user names or per-user figures leave this module except the
 * caller's own share.
 */

const PERCENT = 100;
const SHARE_DECIMALS = 10;

export type WrappedServerSummary = {
    seconds: number;
    plays: number;
    activeUsers: number;
    topTitle: WrappedTitle | null;
    userSharePct: number;
};

type ServerYear = Omit<WrappedServerSummary, "userSharePct" | "topTitle"> & { topTitle: TitleRow | null };

/** Year-wide totals for the scope, cached per (year, effective scope + mode). */
const getServerYear = (since: number, until: number, allowedServerIds: string[] | undefined, scopeKey: string): ServerYear =>
    getCachedStats(buildStatsKey("wrapped-server-year", { since, until, scope: scopeKey }), STATS_CACHE_TTL_MS, () => {
        const scope = serverClause("h.serverId", allowedServerIds);
        const args = [since, until, ...scope.args];
        const totals = db.prepare(`
            SELECT COALESCE(SUM(${SECONDS}), 0) AS seconds,
                   COUNT(DISTINCT CASE WHEN ${QUALIFIED} THEN ${USER_PLAY_KEY} END) AS plays,
                   COUNT(DISTINCT h.userId) AS activeUsers
            FROM activity_history h
            WHERE h.startTime >= ? AND h.startTime < ? AND h.userId IS NOT NULL${scope.where}
        `).get(...args) as Omit<ServerYear, "topTitle">;
        const top = db.prepare(`
            SELECT ${TITLE_ID} AS mediaId, t.title AS title, t.year AS year,
                   COUNT(DISTINCT ${USER_PLAY_KEY}) AS plays, SUM(${SECONDS}) AS seconds
            FROM activity_history h
            JOIN media_items m ON m.id = h.mediaId
            JOIN media_items t ON t.id = ${TITLE_ID}
            WHERE h.startTime >= ? AND h.startTime < ? AND h.userId IS NOT NULL AND ${QUALIFIED}${scope.where}
            GROUP BY mediaId
            ORDER BY plays DESC, seconds DESC, t.title
            LIMIT 1
        `).get(...args) as TitleRow | undefined;
        return { ...totals, topTitle: top ?? null };
    });

export const getWrappedServerSummary = (
    userSeconds: number,
    since: number,
    until: number,
    allowedServerIds: string[] | undefined,
    scopeKey: string,
): WrappedServerSummary | null => {
    const year = getServerYear(since, until, allowedServerIds, scopeKey);
    if (year.seconds <= 0) return null;
    return {
        seconds: year.seconds,
        plays: year.plays,
        activeUsers: year.activeUsers,
        topTitle: year.topTitle ? titlesWithThumbs([year.topTitle], allowedServerIds)[0] : null,
        userSharePct: Math.round((userSeconds / year.seconds) * PERCENT * SHARE_DECIMALS) / SHARE_DECIMALS,
    };
};
