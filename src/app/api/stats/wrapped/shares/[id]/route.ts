import { NextResponse } from "next/server";
import { requireSessionOrDeny } from "@/lib/personal-session";
import { isOwnerLike } from "@/lib/auth-guard";
import { Logger } from "@/lib/logger";
import { revokeShare } from "@/lib/stats/wrapped-share";

export const dynamic = "force-dynamic";

const MAX_ID_LENGTH = 64;

/**
 * DELETE /api/stats/wrapped/shares/<id> → 204, or 404 when the link does not
 * exist OR is not the caller's (same answer, so ids cannot be probed).
 * Authorization: requireSession (API keys → 403); the creator revokes their
 * own links, owner-like sessions may revoke any. Works with sharing off too,
 * so a link can always be withdrawn.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireSessionOrDeny(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    if (!id || id.length > MAX_ID_LENGTH) return NextResponse.json({ error: "Not found" }, { status: 404 });

    try {
        const revoked = revokeShare(id, { accountId: auth.user.id, ownerLike: isOwnerLike(auth.user) });
        return revoked ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "Not found" }, { status: 404 });
    } catch (error) {
        Logger.error("Failed to revoke share link:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
