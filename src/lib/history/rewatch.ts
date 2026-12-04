import type Database from "better-sqlite3";
import { db as defaultDb } from "../db";
import { QUALIFIED_PLAY, LOCAL_DAY } from "../stats/title-detail-query";

export type RewatchSummary = {
    /** Qualified plays of this item by this user, counted once per local day (as stats do). */
    plays: number;
    firstAt: number | null;
    lastAt: number | null;
};

/**
 * How often one user has watched one item, across every server (mediaId is the
 * cross-server identity). Same qualification and per-day dedupe as the
 * statistics pages, so the numbers agree everywhere.
 */
export function getRewatchSummary(
    params: { userId: string; mediaId: number; allowedServerIds?: string[] },
    database: Database.Database = defaultDb,
): RewatchSummary {
    const scope = params.allowedServerIds?.length
        ? { sql: ` AND h.serverId IN (${params.allowedServerIds.map(() => "?").join(",")})`, args: params.allowedServerIds }
        : { sql: "", args: [] as string[] };
    const row = database
        .prepare(
            `SELECT COUNT(DISTINCT ${LOCAL_DAY}) AS plays, MIN(h.startTime) AS firstAt, MAX(h.startTime) AS lastAt
             FROM activity_history h
             WHERE h.userId = ? AND h.mediaId = ? AND ${QUALIFIED_PLAY}${scope.sql}`,
        )
        .get(params.userId, params.mediaId, ...scope.args) as { plays: number; firstAt: number | null; lastAt: number | null };
    return { plays: row.plays ?? 0, firstAt: row.firstAt ?? null, lastAt: row.lastAt ?? null };
}
