import { NextResponse } from "next/server";
import { requireSessionOrDeny } from "@/lib/personal-session";
import { isPlainObject, readJsonBody } from "@/lib/json-request";
import { Logger } from "@/lib/logger";
import { TASTE_VISIBILITIES, isTasteVisibility, setTasteConsent } from "@/lib/stats/wrapped-consent";
import { createFixedWindowLimiter } from "@/lib/rate-limit";

const HOUR_MS = 60 * 60 * 1000;
/** Generous for a human toggling a switch; stops a loop from growing the audit table. */
const CONSENT_CHANGES_PER_HOUR = 30;
const consentLimiter = createFixedWindowLimiter({ windowMs: HOUR_MS, maxPerKey: CONSENT_CHANGES_PER_HOUR });

export const dynamic = "force-dynamic";

/**
 * PUT /api/stats/wrapped/consent  body `{ visibility: "named" | "pseudonymous" | "excluded" }`
 * → `{ visibility, updatedAt }`.
 *
 * Authorization: requireSession (API keys → 403); always the caller's own
 * consent. JSON content type required. Every change is audited.
 */
export async function PUT(request: Request) {
    const auth = await requireSessionOrDeny(request);
    if (!auth.ok) return auth.response;
    if (!consentLimiter.allow(auth.user.id)) {
        return NextResponse.json({ error: "Too many changes, try again later" }, { status: 429 });
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const visibility = isPlainObject(parsed.body) ? parsed.body.visibility : undefined;
    if (!isTasteVisibility(visibility)) {
        return NextResponse.json({ error: `visibility must be one of: ${TASTE_VISIBILITIES.join(", ")}` }, { status: 400 });
    }

    try {
        return NextResponse.json(setTasteConsent(auth.user.id, visibility));
    } catch (error) {
        Logger.error("Failed to save taste consent:", error);
        return NextResponse.json({ error: "Failed to save consent" }, { status: 500 });
    }
}
