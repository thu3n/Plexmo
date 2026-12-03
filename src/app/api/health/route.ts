import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { Logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Liveness probe for Docker HEALTHCHECK and uptime monitors. Deliberately
 * public and deliberately bare: it proves the process serves requests and the
 * database answers, and reveals nothing else (no version, no counts).
 */
export async function GET() {
    try {
        db.prepare("SELECT 1").get();
        return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        Logger.error("[Health] Database check failed:", error);
        return NextResponse.json({ status: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
}
