import { db } from "../db";
import { buildQualityFilter, type QualityParams } from "./server-quality-filter";

/**
 * Which clients stall. Stall time (bufferCounter, v20) is measured live: time
 * the playback position did not move while Plex reported the stream active.
 * Rows from before v20 count as stall-free unless the migration proved a
 * stall — that undercounts old periods rather than inflating them. Imports
 * carry no live state and are excluded.
 */

/** A play counts as "stalled" once it lost at least this much time. */
export const STALLED_PLAY_MIN_SECONDS = 30;
const DEFAULT_CLIENT_LIMIT = 10;
const UNKNOWN_CLIENT = "Unknown";

export type StallingClient = {
    platform: string;
    player: string;
    plays: number;
    stalledPlays: number;
    stallSeconds: number;
    /** Stall time / (watch + stall time), 0..100. */
    share: number;
};

type StallRow = Omit<StallingClient, "share"> & { playSeconds: number };

const percentOf = (part: number, total: number): number => (total > 0 ? Math.round((part / total) * 100) : 0);

/** Per platform + player, clients with any stall time, most stalled first. */
export const getStallingClients = (params: QualityParams & { limit?: number }): StallingClient[] => {
    const { where, args } = buildQualityFilter(params);
    const limit = params.limit ?? DEFAULT_CLIENT_LIMIT;

    const rows = db.prepare(`
        SELECT COALESCE(NULLIF(h.platform, ''), '${UNKNOWN_CLIENT}') AS platform,
               COALESCE(NULLIF(h.player, ''), '${UNKNOWN_CLIENT}') AS player,
               COUNT(*) AS plays,
               SUM(CASE WHEN COALESCE(h.bufferCounter, 0) >= ? THEN 1 ELSE 0 END) AS stalledPlays,
               SUM(COALESCE(h.bufferCounter, 0)) AS stallSeconds,
               SUM(COALESCE(h.play_duration, h.duration, 0)) AS playSeconds
        FROM activity_history h
        WHERE ${where} AND h.importSource IS NULL
        GROUP BY platform, player
        HAVING stallSeconds > 0
        ORDER BY stallSeconds DESC, plays DESC
        LIMIT ?
    `).all(STALLED_PLAY_MIN_SECONDS, ...args, limit) as StallRow[];

    return rows.map(({ playSeconds, ...client }) => ({
        ...client,
        share: percentOf(client.stallSeconds, playSeconds + client.stallSeconds),
    }));
};
