import { db } from "../db";
import { Logger } from "../logger";
import { QUALIFIED, SECONDS, TITLE_ID, serverClause, type WrappedWhere } from "./wrapped-sql";

/**
 * Top directors and actors of one user's year, from library_item_people
 * (migration v24, filled by the library sync + people enrichment). People
 * are matched by name across servers — Plex tag ids are per server — and a
 * title on two servers counts once. null while the table is empty.
 */

const TOP_PEOPLE = 5;
const PEOPLE_TABLE = "library_item_people";

export type CastEntry = { name: string; titles: number; seconds: number; thumb: string | null };
export type WrappedCast = { directors: CastEntry[]; actors: CastEntry[] };

type Kind = "director" | "actor";

const hasPeople = (): boolean => {
    const table = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(PEOPLE_TABLE);
    return !!table && !!db.prepare(`SELECT 1 FROM ${PEOPLE_TABLE} LIMIT 1`).get();
};

const topPeople = (kind: Kind, { where, args }: WrappedWhere, allowedServerIds: string[] | undefined): CastEntry[] => {
    const scope = serverClause("li.serverId", allowedServerIds);
    return db.prepare(`
        WITH ut AS (
            SELECT ${TITLE_ID} AS tid, SUM(${SECONDS}) AS seconds
            FROM activity_history h JOIN media_items m ON m.id = h.mediaId
            WHERE ${where} AND ${QUALIFIED}
            GROUP BY tid
        ),
        pp AS (
            SELECT li.mediaId AS tid, p.name AS name, MAX(p.thumb) AS thumb, MIN(p.ordinal) AS ordinal
            FROM ${PEOPLE_TABLE} p
            JOIN library_items li ON li.serverId = p.serverId AND li.ratingKey = p.ratingKey
            WHERE p.kind = ? AND li.mediaId IN (SELECT tid FROM ut)${scope.where}
            GROUP BY li.mediaId, p.name
        )
        SELECT pp.name AS name, COUNT(*) AS titles, SUM(ut.seconds) AS seconds, MAX(pp.thumb) AS thumb
        FROM pp JOIN ut ON ut.tid = pp.tid
        GROUP BY pp.name
        ORDER BY titles DESC, seconds DESC, MIN(pp.ordinal), pp.name
        LIMIT ?
    `).all(...args, kind, ...scope.args, TOP_PEOPLE) as CastEntry[];
};

export const getWrappedCast = (filter: WrappedWhere, allowedServerIds: string[] | undefined): WrappedCast | null => {
    try {
        if (!hasPeople()) return null;
        const cast = { directors: topPeople("director", filter, allowedServerIds), actors: topPeople("actor", filter, allowedServerIds) };
        return cast.directors.length > 0 || cast.actors.length > 0 ? cast : null;
    } catch (e) {
        // A people schema other than v24's (shared volume with another build) — degrade to "no cast".
        Logger.error("[Wrapped] Cast query failed:", e);
        return null;
    }
};
