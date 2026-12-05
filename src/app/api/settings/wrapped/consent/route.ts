import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-guard";
import { Logger } from "@/lib/logger";
import { resetAllTasteConsents } from "@/lib/stats/wrapped-consent";

export const dynamic = "force-dynamic";

/**
 * DELETE /api/settings/wrapped/consent — owner-only: every user's taste
 * consent back to `unset` (pseudonymous). Writes one audit row → `{ reset }`.
 */
export async function DELETE(request: Request) {
    const owner = await requireOwner(request);
    if (!owner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    try {
        return NextResponse.json({ reset: resetAllTasteConsents(owner.id) });
    } catch (error) {
        Logger.error("Failed to reset taste consents:", error);
        return NextResponse.json({ error: "Failed to reset consents" }, { status: 500 });
    }
}
