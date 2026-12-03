import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-guard";
import { getSystemInfo } from "@/lib/system-info";
import { Logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** Runtime/database facts for Settings → About. Owner-only: includes the DB path. */
export async function GET(request: Request) {
    if (!(await requireOwner(request))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    try {
        return NextResponse.json(getSystemInfo(), { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        Logger.error("Failed to read system info:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
