import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-guard";
import { getRecentLogs, isLogLevel } from "@/lib/log-buffer";

export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 300;
const MAX_LIMIT = 1000;

/** Recent server log lines (redacted). Owner-only: logs name users, IPs and servers. */
export async function GET(request: Request) {
    if (!(await requireOwner(request))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const levelParam = searchParams.get("level");
    const minLevel = isLogLevel(levelParam) ? levelParam : "debug";
    const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(searchParams.get("limit"))) || DEFAULT_LIMIT));

    return NextResponse.json(
        { lines: getRecentLogs({ minLevel, limit }) },
        { headers: { "Cache-Control": "no-store" } },
    );
}
