import { db } from "../db";
import { findViewerGrant, parseServerIds } from "../authz";
import { Logger } from "../logger";
import type { SharePayload } from "./wrapped-share-payload";
import type { ShareEnvelope } from "./wrapped-share";
import { getWrappedSharingEnabled } from "./wrapped-settings";
import { hashShareToken, isShareTokenFormat } from "./wrapped-share-token";

/**
 * Raw token → frozen payload, or null. A link works only while ALL hold:
 * well-formed token, known hash, unexpired, unrevoked, sharing enabled by the
 * owner, and the creator still authorized (owner of a server, or a live
 * whitelist grant still covering every server the snapshot was built from).
 * Callers must answer every null identically (404) so nothing is probeable.
 */

type LinkRow = {
    id: string;
    accountId: string;
    serverIds: string | null;
    payloadJson: string;
    expiresAt: number;
    revokedAt: number | null;
};

export type ResolvedShare = { id: string; payload: SharePayload };

const isOwnerAccount = (accountId: string): boolean =>
    !!db.prepare("SELECT 1 FROM servers WHERE ownerAccountId = ? LIMIT 1").get(accountId);

const creatorStillAuthorized = (row: LinkRow, envelope: ShareEnvelope, now: number): boolean => {
    if (envelope.creator.role === "owner") return isOwnerAccount(row.accountId);
    if (!envelope.creator.email) return false;
    const grant = findViewerGrant(envelope.creator.email, now);
    if (!grant) return false;
    if (grant.serverIds === "all") return true;
    // Snapshot built with unrestricted scope, or from a server the grant no longer covers.
    const snapshotServers = parseServerIds(row.serverIds);
    if (!snapshotServers) return false;
    const allowed = grant.serverIds;
    return snapshotServers.every((id) => allowed.includes(id));
};

const parseEnvelope = (json: string): ShareEnvelope | null => {
    try {
        const parsed = JSON.parse(json) as Partial<ShareEnvelope> | null;
        return parsed?.creator && parsed.payload ? (parsed as ShareEnvelope) : null;
    } catch (e) {
        Logger.error("[Share] Unreadable share payload:", e);
        return null;
    }
};

export const resolveShareToken = (
    raw: unknown,
    options: { countView?: boolean; now?: number } = {},
): ResolvedShare | null => {
    const { countView = true, now = Date.now() } = options;
    if (!isShareTokenFormat(raw) || !getWrappedSharingEnabled()) return null;

    const row = db.prepare(`
        SELECT id, accountId, serverIds, payloadJson, expiresAt, revokedAt
        FROM wrapped_share_links WHERE tokenHash = ?
    `).get(hashShareToken(raw)) as LinkRow | undefined;
    if (!row || row.revokedAt !== null || row.expiresAt <= now) return null;

    const envelope = parseEnvelope(row.payloadJson);
    if (!envelope || !creatorStillAuthorized(row, envelope, now)) return null;

    if (countView) {
        db.prepare("UPDATE wrapped_share_links SET viewCount = viewCount + 1, lastViewedAt = ? WHERE id = ?").run(now, row.id);
    }
    return { id: row.id, payload: envelope.payload };
};
