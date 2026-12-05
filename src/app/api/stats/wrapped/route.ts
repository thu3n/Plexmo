import { NextResponse } from "next/server";
import { getWrapped, yearBounds } from "@/lib/stats/wrapped";
import { getWrappedPeople, getWrappedYears } from "@/lib/stats/wrapped-people";
import { resolveWrappedTarget } from "@/lib/stats/wrapped-access";
import { resolveWrappedScope } from "@/lib/stats/wrapped-scope";
import { getWrappedServerSummary } from "@/lib/stats/wrapped-server";
import { getWrappedScopeMode, getWrappedSharingEnabled, getWrappedTasteEnabled } from "@/lib/stats/wrapped-settings";
import { STATS_CACHE_TTL_MS, buildStatsKey, getCachedStats } from "@/lib/stats/stats-cache";
import { authorizeApiKeyOrSession } from "@/lib/auth-guard";
import { Logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * GET /api/stats/wrapped?year=2026&user=<accountId>&server=<serverId>
 *
 * Authorization (resolveWrappedTarget): a viewer only ever gets their own
 * Wrapped — naming anyone else is a 403, not a silent fallback. Owners (and
 * read-only API keys, which already see every user via the history export)
 * may pick any user. Servers (resolveWrappedScope): the owner's scope mode
 * decides combined vs per-server; a server outside the caller's scope is a
 * 403. Every cache key carries the effective scope + mode.
 */
export async function GET(request: Request) {
    const user = await authorizeApiKeyOrSession(request);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const target = resolveWrappedTarget(user, searchParams.get("user"), searchParams.get("year"), new Date());
    if (!target.ok) {
        return NextResponse.json({ error: target.error }, { status: target.status });
    }
    const { userId, year, canPickUser } = target;

    try {
        const resolved = resolveWrappedScope({
            access: user.scope,
            mode: getWrappedScopeMode(),
            requestedServer: searchParams.get("server"),
            userId,
            year,
        });
        if (!resolved.ok) {
            return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        const { scope, serverIds, cacheKey } = resolved;
        const { since, until } = yearBounds(year);

        const wrapped = getCachedStats(buildStatsKey("wrapped", { user: userId, year, scope: cacheKey }), STATS_CACHE_TTL_MS, () =>
            getWrapped({ userId, year, allowedServerIds: serverIds, scopeKey: cacheKey }),
        );
        const serverSummary = getWrappedServerSummary(wrapped.totals.seconds, since, until, serverIds, cacheKey);
        const years = getWrappedYears(userId, serverIds);
        const people = canPickUser
            ? getCachedStats(buildStatsKey("wrapped-people", { year, scope: cacheKey }), STATS_CACHE_TTL_MS, () =>
                  getWrappedPeople(since, until, serverIds),
              )
            : null;
        // API keys never get taste data or share links, whatever the owner enabled.
        const isApiKey = user.scope.role === "api";
        const features = {
            tasteMatch: !isApiKey && getWrappedTasteEnabled(),
            sharing: !isApiKey && getWrappedSharingEnabled(),
        };

        return NextResponse.json({ wrapped, years, people, canPickUser, scope, serverSummary, features });
    } catch (error) {
        Logger.error("Failed to build Wrapped:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
