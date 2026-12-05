import { db } from "../db";

/**
 * Per-user taste-match consent. No row = `unset`, treated as pseudonymous.
 * Every change appends to wrapped_consent_events (account + action + time,
 * never an IP), so the audit trail survives the row it describes.
 */

export const TASTE_VISIBILITIES = ["named", "pseudonymous", "excluded"] as const;
export type TasteVisibility = (typeof TASTE_VISIBILITIES)[number];
export type TasteConsent = TasteVisibility | "unset";

export const CONSENT_RESET_ALL_ACTION = "reset_all";
const SET_ACTION_PREFIX = "set_";

export const isTasteVisibility = (value: unknown): value is TasteVisibility =>
    typeof value === "string" && (TASTE_VISIBILITIES as readonly string[]).includes(value);

export const getTasteConsent = (accountId: string): TasteConsent => {
    const row = db.prepare("SELECT visibility FROM wrapped_taste_consent WHERE accountId = ?")
        .get(accountId) as { visibility: string } | undefined;
    return row && isTasteVisibility(row.visibility) ? row.visibility : "unset";
};

/** Every explicit choice; accounts without a row are absent (= unset). */
export const getAllTasteConsents = (): Map<string, TasteVisibility> => {
    const rows = db.prepare("SELECT accountId, visibility FROM wrapped_taste_consent")
        .all() as { accountId: string; visibility: string }[];
    return new Map(rows.filter((r) => isTasteVisibility(r.visibility)).map((r) => [r.accountId, r.visibility as TasteVisibility]));
};

const appendEvent = (accountId: string, action: string, at: number) =>
    db.prepare("INSERT INTO wrapped_consent_events (accountId, action, at) VALUES (?, ?, ?)").run(accountId, action, at);

export const setTasteConsent = (
    accountId: string,
    visibility: TasteVisibility,
    now: number = Date.now(),
): { visibility: TasteVisibility; updatedAt: number } => {
    db.transaction(() => {
        if (getTasteConsent(accountId) === visibility) return;
        db.prepare(`
            INSERT INTO wrapped_taste_consent (accountId, visibility, updatedAt) VALUES (?, ?, ?)
            ON CONFLICT(accountId) DO UPDATE SET visibility = excluded.visibility, updatedAt = excluded.updatedAt
        `).run(accountId, visibility, now);
        appendEvent(accountId, `${SET_ACTION_PREFIX}${visibility}`, now);
    })();
    return { visibility, updatedAt: now };
};

/** Owner reset: everyone back to `unset`. One audit row, attributed to the owner. */
export const resetAllTasteConsents = (actorAccountId: string, now: number = Date.now()): number =>
    db.transaction(() => {
        const { changes } = db.prepare("DELETE FROM wrapped_taste_consent").run();
        appendEvent(actorAccountId, CONSENT_RESET_ALL_ACTION, now);
        return changes;
    })();
