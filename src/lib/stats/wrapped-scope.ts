import { db } from "../db";
import { scopedServerIds, type AccessScope } from "../authz";
import { statsScopeKey } from "./stats-cache";
import { serverClause, yearBounds } from "./wrapped-sql";
import type { WrappedScopeMode } from "./wrapped-settings";

/**
 * Which servers one Rewind covers. effective = requested ∩ the caller's
 * access scope:
 * - `combined` ignores `server` and covers everything the caller may see.
 * - `per_server` covers one server: the requested one (403 when outside the
 *   caller's scope or unknown — the same answer, so ids cannot be probed),
 *   else the user's most-watched server that year, else the first listed.
 * `cacheKey` encodes effective scope + mode for every cache entry built on it.
 */

const MAX_SERVER_ID_LENGTH = 128;

export type WrappedScopeServer = { id: string; name: string };
export type WrappedScope = { mode: WrappedScopeMode; serverId: string | null; servers: WrappedScopeServer[] };

export type ResolvedWrappedScope =
    | { ok: true; scope: WrappedScope; serverIds: string[] | undefined; cacheKey: string }
    | { ok: false; status: 400 | 403; error: string };

export type WrappedScopeRequest = {
    access: AccessScope;
    mode: WrappedScopeMode;
    requestedServer: string | null;
    userId: string;
    year: number;
};

/** Live (non-archived) servers inside the access scope, by name. */
const visibleServers = (allowed: string[] | undefined): WrappedScopeServer[] => {
    const scope = serverClause("id", allowed);
    return db.prepare(`SELECT id, name FROM servers WHERE archivedAt IS NULL${scope.where} ORDER BY name COLLATE NOCASE, id`)
        .all(...scope.args) as WrappedScopeServer[];
};

const mostWatchedServer = (userId: string, year: number, candidates: string[]): string | null => {
    if (candidates.length === 0) return null;
    const { since, until } = yearBounds(year);
    const scope = serverClause("h.serverId", candidates);
    const row = db.prepare(`
        SELECT h.serverId AS serverId FROM activity_history h
        WHERE h.userId = ? AND h.startTime >= ? AND h.startTime < ?${scope.where}
        GROUP BY h.serverId ORDER BY SUM(COALESCE(h.play_duration, h.duration)) DESC, h.serverId LIMIT 1
    `).get(userId, since, until, ...scope.args) as { serverId: string } | undefined;
    return row?.serverId ?? null;
};

const keyFor = (serverIds: string[] | undefined, mode: WrappedScopeMode) => `${statsScopeKey(serverIds)}|${mode}`;

export const resolveWrappedScope = (req: WrappedScopeRequest): ResolvedWrappedScope => {
    const allowed = scopedServerIds(req.access);
    const servers = visibleServers(allowed);
    const requested = req.requestedServer?.trim() || null;
    if (requested && requested.length > MAX_SERVER_ID_LENGTH) {
        return { ok: false, status: 400, error: "Invalid server" };
    }

    if (req.mode === "combined") {
        return { ok: true, scope: { mode: "combined", serverId: null, servers }, serverIds: allowed, cacheKey: keyFor(allowed, "combined") };
    }

    const ids = servers.map((s) => s.id);
    if (requested && !ids.includes(requested)) {
        return { ok: false, status: 403, error: "Forbidden: server outside your scope" };
    }
    const serverId = requested ?? mostWatchedServer(req.userId, req.year, ids) ?? ids[0] ?? null;
    // No visible server at all: stay inside the access scope rather than widening.
    const serverIds = serverId ? [serverId] : allowed;
    return { ok: true, scope: { mode: "per_server", serverId, servers }, serverIds, cacheKey: keyFor(serverIds, "per_server") };
};
