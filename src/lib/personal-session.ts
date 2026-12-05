import { NextResponse } from "next/server";
import { requireSession, type AuthorizedUser } from "@/lib/auth-guard";
import { validateApiKey } from "@/lib/api-auth";

/**
 * Route-level wrapper around requireSession for personal-data routes (taste
 * match, consent, share links). A valid API key is a principal with the wrong
 * kind of credential → 403; no principal at all → 401.
 */
export type PersonalSessionResult = { ok: true; user: AuthorizedUser } | { ok: false; response: NextResponse };

export async function requireSessionOrDeny(request: Request): Promise<PersonalSessionResult> {
    const user = await requireSession(request);
    if (user) return { ok: true, user };
    return validateApiKey(request)
        ? { ok: false, response: NextResponse.json({ error: "Forbidden: API keys cannot access personal data" }, { status: 403 }) }
        : { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
}
