import { createHash, randomBytes } from "node:crypto";

/**
 * Share-link secrets: 32 random bytes as base64url (43 chars, no padding).
 * Only the sha256 is stored — a leaked DB or backup cannot be turned back
 * into working links. Mirrors the invite-token pattern in src/lib/invites.ts.
 */

export const SHARE_TOKEN_BYTES = 32;
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const newShareToken = (): string => randomBytes(SHARE_TOKEN_BYTES).toString("base64url");

export const hashShareToken = (raw: string): string => createHash("sha256").update(raw).digest("hex");

export const isShareTokenFormat = (raw: unknown): raw is string =>
    typeof raw === "string" && SHARE_TOKEN_PATTERN.test(raw);
