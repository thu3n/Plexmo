import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-guard";
import { Logger } from "@/lib/logger";
import { getWrappedSettings, updateWrappedSettings } from "@/lib/stats/wrapped-settings";
import { parseWrappedSettingsPatch } from "@/lib/stats/wrapped-settings-validation";

export const dynamic = "force-dynamic";

/**
 * GET/PUT /api/settings/wrapped — owner-only Rewind settings
 * `{ scopeMode, tasteEnabled, sharingEnabled }`. PUT takes any subset and
 * answers with the full, stored result. The pseudonym salt is never exposed.
 */

export async function GET(request: Request) {
    if (!(await requireOwner(request))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json(getWrappedSettings());
}

export async function PUT(request: Request) {
    if (!(await requireOwner(request))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const patch = parseWrappedSettingsPatch(body);
    if (!patch.ok) {
        return NextResponse.json({ error: patch.error }, { status: 400 });
    }

    try {
        return NextResponse.json(updateWrappedSettings(patch.value));
    } catch (error) {
        Logger.error("Failed to save Rewind settings:", error);
        return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
    }
}
