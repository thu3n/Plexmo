import { randomUUID } from "node:crypto";
import { db } from "../db";
import type { SharePayload } from "./wrapped-share-payload";
import { hashShareToken, newShareToken } from "./wrapped-share-token";

/**
 * Public Rewind share links: create, list, revoke. Resolution of a raw token
 * (the public side) lives in wrapped-share-resolve.ts and is re-exported here.
 *
 * Stored `payloadJson` is an envelope `{ creator, payload }`. `creator` (role
 * + whitelist email at creation) lets resolution re-check that the creator is
 * still authorized; it never leaves the server.
 */

export { resolveShareToken, type ResolvedShare } from "./wrapped-share-resolve";
export type { SharePayload, PublicSharePayload } from "./wrapped-share-payload";

export const SHARE_EXPIRY_DAYS = [7, 30, 90] as const;
export type ShareExpiryDays = (typeof SHARE_EXPIRY_DAYS)[number];
export const DEFAULT_SHARE_EXPIRY_DAYS: ShareExpiryDays = 30;
export const MAX_ACTIVE_SHARES = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ShareCreator = { role: "owner" | "viewer"; email: string | null };
export type ShareEnvelope = { creator: ShareCreator; payload: SharePayload };

export type ShareStatus = "active" | "expired" | "revoked";
export type ShareListItem = {
    id: string;
    year: number;
    createdAt: number;
    expiresAt: number;
    revokedAt: number | null;
    viewCount: number;
    status: ShareStatus;
};

export type CreateShareInput = {
    accountId: string;
    year: number;
    /** Effective server scope at creation; null = unrestricted. */
    serverIds: string[] | undefined;
    creator: ShareCreator;
    payload: SharePayload;
    expiresInDays: ShareExpiryDays;
    now?: number;
};

export type CreateShareResult =
    | { ok: true; id: string; rawToken: string; expiresAt: number }
    | { ok: false; reason: "limit" };

export const isShareExpiryDays = (value: unknown): value is ShareExpiryDays =>
    typeof value === "number" && (SHARE_EXPIRY_DAYS as readonly number[]).includes(value);

const countActive = (accountId: string, now: number): number =>
    (db.prepare("SELECT COUNT(*) AS n FROM wrapped_share_links WHERE accountId = ? AND revokedAt IS NULL AND expiresAt > ?")
        .get(accountId, now) as { n: number }).n;

/** Revoked/expired rows are kept this long (so the list explains them), then deleted. */
const DEAD_LINK_RETENTION_MS = 30 * DAY_MS;
const REDACTED_PAYLOAD = "{}";

const purgeDeadLinks = (now: number) =>
    db.prepare(`
        DELETE FROM wrapped_share_links WHERE COALESCE(revokedAt, expiresAt) < ?
    `).run(now - DEAD_LINK_RETENTION_MS);

export const createShare = (input: CreateShareInput): CreateShareResult => {
    const now = input.now ?? Date.now();
    return db.transaction((): CreateShareResult => {
        purgeDeadLinks(now);
        if (countActive(input.accountId, now) >= MAX_ACTIVE_SHARES) return { ok: false, reason: "limit" };
        const id = randomUUID();
        const rawToken = newShareToken();
        const expiresAt = now + input.expiresInDays * DAY_MS;
        const envelope: ShareEnvelope = { creator: input.creator, payload: input.payload };
        db.prepare(`
            INSERT INTO wrapped_share_links (id, tokenHash, accountId, year, serverIds, payloadJson, createdAt, expiresAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            id, hashShareToken(rawToken), input.accountId, input.year,
            input.serverIds ? JSON.stringify(input.serverIds) : null, JSON.stringify(envelope), now, expiresAt,
        );
        return { ok: true, id, rawToken, expiresAt };
    })();
};

type ListRow = Omit<ShareListItem, "status">;

const statusOf = (row: ListRow, now: number): ShareStatus =>
    row.revokedAt !== null ? "revoked" : row.expiresAt <= now ? "expired" : "active";

export const listShares = (accountId: string, now: number = Date.now()): ShareListItem[] =>
    (db.prepare(`
        SELECT id, year, createdAt, expiresAt, revokedAt, viewCount
        FROM wrapped_share_links WHERE accountId = ? ORDER BY createdAt DESC
    `).all(accountId) as ListRow[]).map((row) => ({ ...row, status: statusOf(row, now) }));

/**
 * Revoke one link. The creator may revoke their own; owner-like callers any.
 * false = not found OR not yours — the route answers both with the same 404.
 */
export const revokeShare = (
    id: string,
    caller: { accountId: string; ownerLike: boolean },
    now: number = Date.now(),
): boolean => {
    const row = db.prepare("SELECT accountId FROM wrapped_share_links WHERE id = ?").get(id) as { accountId: string } | undefined;
    if (!row || (row.accountId !== caller.accountId && !caller.ownerLike)) return false;
    // The snapshot holds personal data; a revoked link never serves it again.
    db.prepare("UPDATE wrapped_share_links SET revokedAt = COALESCE(revokedAt, ?), payloadJson = ? WHERE id = ?")
        .run(now, REDACTED_PAYLOAD, id);
    return true;
};
