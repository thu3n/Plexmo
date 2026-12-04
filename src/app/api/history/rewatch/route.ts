import { NextResponse } from "next/server";
import { authorizeApiKeyOrSession } from "@/lib/auth-guard";
import { scopedServerIds } from "@/lib/authz";
import { getRewatchSummary } from "@/lib/history/rewatch";
import { Logger } from "@/lib/logger";

/** GET /api/history/rewatch?userId=&mediaId= — how often this user has watched this item. */
export async function GET(request: Request) {
    const user = await authorizeApiKeyOrSession(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId") ?? "";
    const mediaId = Number(searchParams.get("mediaId"));
    if (!userId || userId.length > 64 || !Number.isInteger(mediaId) || mediaId <= 0) {
        return NextResponse.json({ error: "userId and a numeric mediaId are required" }, { status: 400 });
    }

    try {
        // Viewer scoping: only plays on servers this user may see count.
        return NextResponse.json(getRewatchSummary({ userId, mediaId, allowedServerIds: scopedServerIds(user.scope) }));
    } catch (error) {
        Logger.error("Rewatch summary failed:", error);
        return NextResponse.json({ error: "Failed to load watch count" }, { status: 500 });
    }
}
