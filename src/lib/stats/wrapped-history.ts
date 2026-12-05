import { db } from "../db";
import { resolveMediaThumbs, type ThumbRef } from "./media-thumbs";
import { PLAY_KEY, QUALIFIED, SECONDS, TITLE_ID, serverClause, wrappedWhere, yearBounds } from "./wrapped-sql";
import { titlesWithThumbs, type TitleRow, type WrappedTitle } from "./wrapped-titles";

/**
 * Wrapped across years: the user's first-ever qualified play (up to the end
 * of the recapped year), year-over-year comparison and this year's
 * discoveries (titles never played before this year). All inside the scope.
 */

const DISCOVERY_TITLES = 5;
const PERCENT = 100;

export type WrappedFirstPlay = { title: string; startTime: number; thumb: ThumbRef | null; mediaId: number | null };
export type WrappedYoY = { prevSeconds: number; prevPlays: number; deltaPct: number | null; basis: "ytd" | "full" };
export type WrappedDiscoveries = { count: number; titles: WrappedTitle[] };

type FirstPlayRow = { title: string; startTime: number; mediaId: number | null };

export const getWrappedFirstPlay = (
    userId: string,
    until: number,
    allowedServerIds: string[] | undefined,
): WrappedFirstPlay | null => {
    const scope = serverClause("h.serverId", allowedServerIds);
    const row = db.prepare(`
        SELECT COALESCE(t.title, h.title) AS title, h.startTime AS startTime, t.id AS mediaId
        FROM activity_history h
        LEFT JOIN media_items m ON m.id = h.mediaId
        LEFT JOIN media_items t ON t.id = ${TITLE_ID}
        WHERE h.userId = ? AND h.startTime < ? AND ${QUALIFIED}${scope.where}
        ORDER BY h.startTime ASC LIMIT 1
    `).get(userId, until, ...scope.args) as FirstPlayRow | undefined;
    if (!row) return null;
    const thumb = row.mediaId !== null ? resolveMediaThumbs([row.mediaId], allowedServerIds).get(row.mediaId) ?? null : null;
    return { title: row.title, startTime: row.startTime, thumb, mediaId: row.mediaId };
};

/**
 * The previous year's totals. For the running year compare like with like:
 * the same stretch of last year up to today ("ytd"); past years compare
 * whole years ("full"). null when there is nothing to compare against.
 */
export const getWrappedYoY = (
    userId: string,
    year: number,
    currentSeconds: number,
    allowedServerIds: string[] | undefined,
    now: number,
): WrappedYoY | null => {
    const prev = yearBounds(year - 1);
    const isRunningYear = now >= yearBounds(year).since && now < yearBounds(year).until;
    const shifted = new Date(now);
    shifted.setFullYear(year - 1);
    const prevUntil = isRunningYear ? Math.min(shifted.getTime(), prev.until) : prev.until;

    const { where, args } = wrappedWhere(prev.since, prevUntil, allowedServerIds, userId);
    const row = db.prepare(`
        SELECT COALESCE(SUM(${SECONDS}), 0) AS seconds,
               COUNT(DISTINCT CASE WHEN ${QUALIFIED} THEN ${PLAY_KEY} END) AS plays
        FROM activity_history h WHERE ${where}
    `).get(...args) as { seconds: number; plays: number };
    if (row.seconds === 0 && row.plays === 0) return null;

    return {
        prevSeconds: row.seconds,
        prevPlays: row.plays,
        deltaPct: row.seconds > 0 ? Math.round(((currentSeconds - row.seconds) / row.seconds) * PERCENT) : null,
        basis: isRunningYear ? "ytd" : "full",
    };
};

export const getWrappedDiscoveries = (
    userId: string,
    year: number,
    allowedServerIds: string[] | undefined,
): WrappedDiscoveries => {
    const { since, until } = yearBounds(year);
    const scope = serverClause("h.serverId", allowedServerIds);
    const rows = db.prepare(`
        WITH prior AS (
            SELECT DISTINCT ${TITLE_ID} AS tid
            FROM activity_history h JOIN media_items m ON m.id = h.mediaId
            WHERE h.userId = ? AND h.startTime < ? AND ${QUALIFIED}${scope.where}
        ),
        cur AS (
            SELECT ${TITLE_ID} AS tid, COUNT(DISTINCT ${PLAY_KEY}) AS plays, SUM(${SECONDS}) AS seconds
            FROM activity_history h JOIN media_items m ON m.id = h.mediaId
            WHERE h.userId = ? AND h.startTime >= ? AND h.startTime < ? AND ${QUALIFIED}${scope.where}
            GROUP BY tid
        )
        SELECT cur.tid AS mediaId, t.title AS title, t.year AS year, cur.plays AS plays, cur.seconds AS seconds
        FROM cur JOIN media_items t ON t.id = cur.tid
        WHERE cur.tid NOT IN (SELECT tid FROM prior)
        ORDER BY cur.seconds DESC, t.title
    `).all(userId, since, ...scope.args, userId, since, until, ...scope.args) as TitleRow[];
    return { count: rows.length, titles: titlesWithThumbs(rows.slice(0, DISCOVERY_TITLES), allowedServerIds) };
};
