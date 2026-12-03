import { db } from "../db";

type PausedRow = { serverId: string; sessionKey: string; pausedSince: number };

const pausedStmt = db.prepare<[], PausedRow>(
    "SELECT serverId, sessionKey, pausedSince FROM active_sessions WHERE pausedSince IS NOT NULL"
);

/** When each currently paused session paused, keyed like PlexSession.id ("<serverId>:<streamKey>"). */
export const pausedSinceByKey = (): Map<string, number> =>
    new Map(pausedStmt.all().map((row) => [`${row.serverId}:${row.sessionKey}`, row.pausedSince]));
