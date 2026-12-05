import { NextResponse } from "next/server";
import { requireSessionOrDeny } from "@/lib/personal-session";
import { readJsonBody } from "@/lib/json-request";
import { Logger } from "@/lib/logger";
import { getWrappedSharingEnabled } from "@/lib/stats/wrapped-settings";
import { listShares } from "@/lib/stats/wrapped-share";
import { createShareForUser, parseShareCreateBody } from "@/lib/stats/wrapped-share-create";
import { allowShareCreate } from "@/lib/stats/wrapped-share-http";

export const dynamic = "force-dynamic";

/**
 * GET  /api/stats/wrapped/shares → the caller's own links
 *      `[{ id, year, createdAt, expiresAt, revokedAt, viewCount, status }]`
 * POST /api/stats/wrapped/shares `{ year, server?, expiresInDays: 7|30|90 }`
 *      → 201 `{ id, path: "/share/<raw>", expiresAt }` (raw token shown once)
 *
 * Authorization: requireSession (API keys → 403); 403 while the owner has
 * sharing off. The snapshot uses the caller's own effective scope. Creates are
 * limited to 10/hour per account and 5 active links per account (429).
 */

const sharingDisabled = () => NextResponse.json({ error: "Sharing is disabled" }, { status: 403 });
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
    const auth = await requireSessionOrDeny(request);
    if (!auth.ok) return auth.response;
    if (!getWrappedSharingEnabled()) return sharingDisabled();

    try {
        return NextResponse.json(listShares(auth.user.id), { headers: NO_STORE });
    } catch (error) {
        Logger.error("Failed to list share links:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const auth = await requireSessionOrDeny(request);
    if (!auth.ok) return auth.response;
    if (!getWrappedSharingEnabled()) return sharingDisabled();
    if (!allowShareCreate(auth.user.id)) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const input = parseShareCreateBody(parsed.body);
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

    try {
        const outcome = createShareForUser(auth.user, input.value);
        return outcome.ok
            ? NextResponse.json(outcome.body, { status: outcome.status, headers: NO_STORE })
            : NextResponse.json({ error: outcome.error }, { status: outcome.status });
    } catch (error) {
        Logger.error("Failed to create share link:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
