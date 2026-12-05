import { NextResponse } from "next/server";
import { requireSessionOrDeny } from "@/lib/personal-session";
import { Logger } from "@/lib/logger";
import { resolveWrappedTarget } from "@/lib/stats/wrapped-access";
import { resolveWrappedScope } from "@/lib/stats/wrapped-scope";
import { getWrappedScopeMode } from "@/lib/stats/wrapped-settings";
import { getTasteMatches } from "@/lib/stats/wrapped-taste-service";

export const dynamic = "force-dynamic";

/**
 * GET /api/stats/wrapped/taste?year=2026&server=<id>
 *
 * Authorization: requireSession (API keys → 403). Always the caller's own
 * matches — there is no `user` parameter. Servers: resolveWrappedScope, so a
 * candidate is only ever someone with plays inside the caller's effective
 * scope. Masking/consent: wrapped-taste-service.ts. Never cached per viewer.
 */
export async function GET(request: Request) {
    const auth = await requireSessionOrDeny(request);
    if (!auth.ok) return auth.response;
    const { user } = auth;

    const { searchParams } = new URL(request.url);
    const target = resolveWrappedTarget(user, null, searchParams.get("year"), new Date());
    if (!target.ok) return NextResponse.json({ error: target.error }, { status: target.status });

    try {
        const resolved = resolveWrappedScope({
            access: user.scope,
            mode: getWrappedScopeMode(),
            requestedServer: searchParams.get("server"),
            userId: user.id,
            year: target.year,
        });
        if (!resolved.ok) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

        const body = getTasteMatches({
            viewerId: user.id,
            year: target.year,
            serverIds: resolved.serverIds,
            cacheKey: resolved.cacheKey,
        });
        return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        Logger.error("Failed to build taste match:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
