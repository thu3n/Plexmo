import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-guard";
import { createInvite, listInvites, revokeInvite, type InviteType } from "@/lib/invites";
import { Logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const INVITE_TYPES: InviteType[] = ["onboarding", "access"];
const MAX_LABEL_LENGTH = 100;
const MAX_EXPIRY_MS = 365 * 24 * 60 * 60 * 1000;

/** Never expose tokenHash — it is not a secret, but nothing needs it either. */
const sanitize = <T extends { tokenHash: string }>(invite: T) => {
    const { tokenHash, ...rest } = invite;
    void tokenHash;
    return rest;
};

export async function GET(req: NextRequest) {
    if (!(await requireOwner(req))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    try {
        return NextResponse.json({ invites: listInvites().map(sanitize) });
    } catch (error) {
        Logger.error("Failed to list invites:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const user = await requireOwner(req);
    if (!user) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    try {
        const body = await req.json();
        const type = body.type as InviteType;
        if (!INVITE_TYPES.includes(type)) {
            return NextResponse.json({ error: "Invalid invite type" }, { status: 400 });
        }
        const expiresAt = new Date(body.expiresAt);
        const now = Date.now();
        if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= now) {
            return NextResponse.json({ error: "Expiry must be in the future" }, { status: 400 });
        }
        if (expiresAt.getTime() - now > MAX_EXPIRY_MS) {
            return NextResponse.json({ error: "Expiry too far in the future" }, { status: 400 });
        }
        const label = typeof body.label === "string" ? body.label.slice(0, MAX_LABEL_LENGTH) : null;
        const serverIds =
            type === "access" && Array.isArray(body.serverIds)
                ? body.serverIds.filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
                : null;

        const { invite, rawToken } = createInvite({
            type,
            label,
            expiresAt: expiresAt.toISOString(),
            serverIds,
            createdByAccountId: user.id,
        });

        // The ONLY response that ever carries the raw token — it is not stored.
        // A path, not a URL: behind a proxy the server cannot know the public
        // origin (req.nextUrl.origin is the internal one), so the browser
        // completes it with location.origin + the URL Base.
        return NextResponse.json({
            invite: sanitize(invite),
            invitePath: `/invite/${rawToken}`,
        });
    } catch (error) {
        Logger.error("Failed to create invite:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    if (!(await requireOwner(req))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    try {
        const id = req.nextUrl.searchParams.get("id");
        if (!id) {
            return NextResponse.json({ error: "ID is required" }, { status: 400 });
        }
        const result = revokeInvite(id);
        if (!result.found) {
            return NextResponse.json({ error: "Invite not found" }, { status: 404 });
        }
        return NextResponse.json({ success: true, removedAccessEmail: result.removedAccessEmail });
    } catch (error) {
        Logger.error("Failed to revoke invite:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
