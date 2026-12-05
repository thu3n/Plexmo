import { NextResponse } from "next/server";
import { resolveShareToken } from "@/lib/stats/wrapped-share";
import { toPublicSharePayload } from "@/lib/stats/wrapped-share-payload";
import { allowShareLookup, shareNotFound, shareRateLimited, withShareHeaders } from "@/lib/stats/wrapped-share-http";

export const dynamic = "force-dynamic";

/**
 * GET /api/share/view?t=<token> — PUBLIC (exact path in PUBLIC_API_PATHS).
 * The share token is the credential: resolveShareToken checks format, hash,
 * expiry, revocation, the owner's sharing switch and that the creator is still
 * authorized. → `{ payload, imageCount }`; every failure is the same 404.
 * Rate limited per client and globally; noindex / no-referrer / no-store.
 */
export async function GET(request: Request) {
    if (!allowShareLookup(request)) return shareRateLimited();

    const token = new URL(request.url).searchParams.get("t");
    const share = resolveShareToken(token);
    if (!share) return shareNotFound();

    return withShareHeaders(
        NextResponse.json({ payload: toPublicSharePayload(share.payload), imageCount: share.payload.images.length }),
    );
}
