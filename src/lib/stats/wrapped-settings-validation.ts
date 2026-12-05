import { isWrappedScopeMode, type WrappedSettings } from "./wrapped-settings";

/**
 * Validates a PUT /api/settings/wrapped body. Pure (no DB) so the rules are
 * unit-tested on their own. Unknown keys are refused rather than ignored, so
 * a typo never looks like a successful save.
 */

const ALLOWED_KEYS = new Set<keyof WrappedSettings>(["scopeMode", "tasteEnabled", "sharingEnabled"]);

export type SettingsPatchResult =
    | { ok: true; value: Partial<WrappedSettings> }
    | { ok: false; error: string };

export const parseWrappedSettingsPatch = (body: unknown): SettingsPatchResult => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { ok: false, error: "Body must be a JSON object" };
    }
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    if (keys.length === 0) return { ok: false, error: "Nothing to update" };
    const unknown = keys.find((k) => !ALLOWED_KEYS.has(k as keyof WrappedSettings));
    if (unknown) return { ok: false, error: `Unknown setting: ${unknown.slice(0, 64)}` };

    const value: Partial<WrappedSettings> = {};
    if ("scopeMode" in input) {
        if (!isWrappedScopeMode(input.scopeMode)) return { ok: false, error: "scopeMode must be combined or per_server" };
        value.scopeMode = input.scopeMode;
    }
    for (const key of ["tasteEnabled", "sharingEnabled"] as const) {
        if (!(key in input)) continue;
        const flag = input[key];
        if (typeof flag !== "boolean") return { ok: false, error: `${key} must be a boolean` };
        value[key] = flag;
    }
    return { ok: true, value };
};
