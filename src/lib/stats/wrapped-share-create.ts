import type { AuthorizedUser } from "../auth-guard";
import { isPlainObject } from "../json-request";
import { STATS_CACHE_TTL_MS, buildStatsKey, getCachedStats } from "./stats-cache";
import { getWrapped } from "./wrapped";
import { resolveWrappedTarget } from "./wrapped-access";
import { resolveWrappedScope } from "./wrapped-scope";
import { getWrappedScopeMode } from "./wrapped-settings";
import { buildSharePayload } from "./wrapped-share-payload";
import {
    DEFAULT_SHARE_EXPIRY_DAYS, createShare, isShareExpiryDays, type ShareCreator, type ShareExpiryDays,
} from "./wrapped-share";

/**
 * POST /api/stats/wrapped/shares body handling: validate, resolve the
 * creator's OWN effective scope, snapshot their Rewind, store the link.
 */

const SHARE_PATH_PREFIX = "/share/";

export type ShareCreateBody = { year: string | null; server: string | null; expiresInDays: ShareExpiryDays };

export type ShareCreateOutcome =
    | { ok: true; status: 201; body: { id: string; path: string; expiresAt: number } }
    | { ok: false; status: 400 | 403 | 429; error: string };

export const parseShareCreateBody = (raw: unknown): { ok: true; value: ShareCreateBody } | { ok: false; error: string } => {
    if (!isPlainObject(raw)) return { ok: false, error: "Body must be a JSON object" };
    const { year, server, expiresInDays = DEFAULT_SHARE_EXPIRY_DAYS } = raw;
    if (typeof year !== "number" || !Number.isInteger(year)) return { ok: false, error: "year must be an integer" };
    if (server !== undefined && server !== null && typeof server !== "string") return { ok: false, error: "server must be a string" };
    if (!isShareExpiryDays(expiresInDays)) return { ok: false, error: "expiresInDays must be 7, 30 or 90" };
    return { ok: true, value: { year: String(year), server: server ?? null, expiresInDays } };
};

const creatorOf = (user: AuthorizedUser): ShareCreator =>
    user.scope.role === "viewer"
        ? { role: "viewer", email: user.email ? user.email.toLowerCase().trim() : null }
        : { role: "owner", email: null };

export const createShareForUser = (user: AuthorizedUser, input: ShareCreateBody, now: Date = new Date()): ShareCreateOutcome => {
    const target = resolveWrappedTarget(user, null, input.year, now);
    if (!target.ok) return { ok: false, status: target.status, error: target.error };

    const resolved = resolveWrappedScope({
        access: user.scope,
        mode: getWrappedScopeMode(),
        requestedServer: input.server,
        userId: user.id,
        year: target.year,
    });
    if (!resolved.ok) return { ok: false, status: resolved.status, error: resolved.error };

    const { serverIds, cacheKey } = resolved;
    const wrapped = getCachedStats(buildStatsKey("wrapped", { user: user.id, year: target.year, scope: cacheKey }), STATS_CACHE_TTL_MS, () =>
        getWrapped({ userId: user.id, year: target.year, allowedServerIds: serverIds, scopeKey: cacheKey }),
    );

    const created = createShare({
        accountId: user.id,
        year: target.year,
        serverIds,
        creator: creatorOf(user),
        payload: buildSharePayload(wrapped),
        expiresInDays: input.expiresInDays,
        now: now.getTime(),
    });
    if (!created.ok) return { ok: false, status: 429, error: "Too many active share links" };
    return {
        ok: true,
        status: 201,
        body: { id: created.id, path: `${SHARE_PATH_PREFIX}${created.rawToken}`, expiresAt: created.expiresAt },
    };
};
