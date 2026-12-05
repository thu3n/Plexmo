import { withBase } from "@/lib/base-path";
import type { ShareExpiryDays, ShareListItem } from "@/lib/stats/wrapped-share";

/** Pure helpers for the public share-links sheet (URLs, labels, error copy). */

export type { ShareExpiryDays, ShareListItem } from "@/lib/stats/wrapped-share";

/** Mirrors SHARE_EXPIRY_DAYS / DEFAULT_SHARE_EXPIRY_DAYS (that module is server-only). */
export const EXPIRY_CHOICES: readonly ShareExpiryDays[] = [7, 30, 90];
export const DEFAULT_EXPIRY: ShareExpiryDays = 30;

export const SHARES_URL = withBase("/api/stats/wrapped/shares");
export const shareItemUrl = (id: string): string => withBase(`/api/stats/wrapped/shares/${encodeURIComponent(id)}`);

const DAY_MS = 24 * 60 * 60 * 1000;
const HTTP_FORBIDDEN = 403;
const HTTP_TOO_MANY = 429;

/** The link a recipient opens: built here, from the browser's own origin, never from server-side Host guesses. */
export const fullShareUrl = (path: string, origin: string): string => origin + withBase(path);

export const expiryLabel = (item: Pick<ShareListItem, "status" | "expiresAt">, now: number): string => {
    if (item.status === "revoked") return "Revoked";
    if (item.status === "expired" || item.expiresAt <= now) return "Expired";
    const days = Math.ceil((item.expiresAt - now) / DAY_MS);
    if (days <= 1) return "Expires within a day";
    return `Expires in ${days} days`;
};

export const viewsLabel = (count: number): string => `${count.toLocaleString("en-US")} ${count === 1 ? "view" : "views"}`;

/** Status-specific copy; the API's own message is a fallback for anything else. */
export const shareErrorMessage = (status: number, apiError: string | undefined): string => {
    if (status === HTTP_FORBIDDEN) return "Share links are turned off on this server. Ask the owner to enable them in Settings → Rewind.";
    if (status === HTTP_TOO_MANY) {
        return apiError === "Too many active share links"
            ? "You already have the maximum number of active links. Revoke one to create another."
            : "You've created a lot of links in a short time. Try again in a while.";
    }
    return apiError || `Request failed (${status})`;
};

export class ShareRequestError extends Error {
    constructor(public readonly status: number, apiError: string | undefined) {
        super(shareErrorMessage(status, apiError));
    }
}

/** fetch → JSON (or null for 204), throwing a ShareRequestError with helpful copy on failure. */
export const shareRequest = async <T>(url: string, init?: { method: "GET" | "POST" | "DELETE"; body?: unknown }): Promise<T> => {
    const res = await fetch(url, {
        method: init?.method ?? "GET",
        cache: "no-store",
        headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
        body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) throw new ShareRequestError(res.status, data?.error);
    return data as T;
};
