import { randomBytes } from "node:crypto";
import { db } from "../db";
import { getSetting, setSetting } from "../settings";

/**
 * Owner settings for Rewind, stored in the `settings` table. Typed getters
 * apply the documented defaults so a fresh instance needs no rows. The
 * pseudonym salt is server-internal: no route may ever return it.
 */

export const WRAPPED_SCOPE_MODE_KEY = "wrapped_scope_mode";
export const WRAPPED_TASTE_ENABLED_KEY = "wrapped_taste_enabled";
export const WRAPPED_SHARING_ENABLED_KEY = "wrapped_sharing_enabled";
export const WRAPPED_PSEUDONYM_SALT_KEY = "wrapped_pseudonym_salt";

export const WRAPPED_SCOPE_MODES = ["combined", "per_server"] as const;
export type WrappedScopeMode = (typeof WRAPPED_SCOPE_MODES)[number];

const DEFAULT_SCOPE_MODE: WrappedScopeMode = "combined";
const DEFAULT_TASTE_ENABLED = true;
const DEFAULT_SHARING_ENABLED = false;
const SALT_BYTES = 32;
const ON = "1";
const OFF = "0";

export type WrappedSettings = { scopeMode: WrappedScopeMode; tasteEnabled: boolean; sharingEnabled: boolean };

export const isWrappedScopeMode = (value: unknown): value is WrappedScopeMode =>
    typeof value === "string" && (WRAPPED_SCOPE_MODES as readonly string[]).includes(value);

const readFlag = (key: string, fallback: boolean): boolean => {
    const raw = getSetting(key);
    if (raw === ON) return true;
    if (raw === OFF) return false;
    return fallback;
};

export const getWrappedScopeMode = (): WrappedScopeMode => {
    const raw = getSetting(WRAPPED_SCOPE_MODE_KEY);
    return isWrappedScopeMode(raw) ? raw : DEFAULT_SCOPE_MODE;
};
export const getWrappedTasteEnabled = (): boolean => readFlag(WRAPPED_TASTE_ENABLED_KEY, DEFAULT_TASTE_ENABLED);
export const getWrappedSharingEnabled = (): boolean => readFlag(WRAPPED_SHARING_ENABLED_KEY, DEFAULT_SHARING_ENABLED);

export const getWrappedSettings = (): WrappedSettings => ({
    scopeMode: getWrappedScopeMode(),
    tasteEnabled: getWrappedTasteEnabled(),
    sharingEnabled: getWrappedSharingEnabled(),
});

export const setWrappedScopeMode = (mode: WrappedScopeMode): void => setSetting(WRAPPED_SCOPE_MODE_KEY, mode);
export const setWrappedTasteEnabled = (on: boolean): void => setSetting(WRAPPED_TASTE_ENABLED_KEY, on ? ON : OFF);
export const setWrappedSharingEnabled = (on: boolean): void => setSetting(WRAPPED_SHARING_ENABLED_KEY, on ? ON : OFF);

/** Apply a partial update in one transaction and return the result. */
export const updateWrappedSettings = (patch: Partial<WrappedSettings>): WrappedSettings => {
    db.transaction(() => {
        if (patch.scopeMode !== undefined) setWrappedScopeMode(patch.scopeMode);
        if (patch.tasteEnabled !== undefined) setWrappedTasteEnabled(patch.tasteEnabled);
        if (patch.sharingEnabled !== undefined) setWrappedSharingEnabled(patch.sharingEnabled);
    })();
    return getWrappedSettings();
};

/**
 * HMAC key for taste-match pseudonyms. Generated on first use; INSERT OR
 * IGNORE + re-read means two concurrent first calls still agree on one salt.
 */
export const getOrCreatePseudonymSalt = (): Buffer => {
    const existing = getSetting(WRAPPED_PSEUDONYM_SALT_KEY);
    if (existing) return Buffer.from(existing, "hex");
    db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)")
        .run(WRAPPED_PSEUDONYM_SALT_KEY, randomBytes(SALT_BYTES).toString("hex"));
    return Buffer.from(getSetting(WRAPPED_PSEUDONYM_SALT_KEY) as string, "hex");
};
