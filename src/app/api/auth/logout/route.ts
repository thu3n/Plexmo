import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/session-cookie";
import { dropVerifiedLegacyCookie } from "@/lib/legacy-session";

export async function POST(req: NextRequest) {
    const response = NextResponse.json({ success: true });
    clearSessionCookie(response, req);
    // Without this a still-valid pre-1.4 `token` would act as a fallback
    // session after logout.
    await dropVerifiedLegacyCookie(response, req, req.cookies);

    return response;
}
