import { withBase } from "@/lib/base-path";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import type { TasteVisibility } from "@/lib/stats/wrapped-consent";
import type { TasteResponse } from "@/lib/stats/wrapped-taste-service";

/**
 * URLs and copy helpers for the taste-match card and consent controls. The
 * response types are server modules' — imported type-only, so no server code
 * reaches the client bundle.
 */

export type { TasteMatch, TasteResponse } from "@/lib/stats/wrapped-taste-service";
export type { TasteConsent, TasteVisibility } from "@/lib/stats/wrapped-consent";

export const CONSENT_URL = withBase("/api/stats/wrapped/consent");

/** SWR key for the caller's own matches; year + server so a picker change refetches. */
export const tasteKey = (year: number, serverId: string | null | undefined): string => {
    const params = new URLSearchParams({ year: String(year) });
    if (serverId) params.set("server", serverId);
    return withBase(`/api/stats/wrapped/taste?${params}`);
};

/** Who can see a `named` user: one server's viewers, or everyone across the combined scope. */
export const consentAudience = (scope: WrappedScope | null | undefined): string =>
    scope && scope.mode === "combined" && scope.servers.length > 1 ? "these servers" : "this server";

export const putConsent = async (visibility: TasteVisibility): Promise<void> => {
    const res = await fetch(CONSENT_URL, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility }),
    });
    if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `Request failed (${res.status})`);
    }
};

/** Excluded viewers get no matches (reciprocity) and a disabled feature has nothing to say — drop the card. */
export const shouldHideTasteCard = (data: TasteResponse): boolean =>
    !data.enabled || data.consent === "excluded" || data.reason === "disabled";

const UNAVAILABLE_COPY: Record<string, string> = {
    pool_too_small: "Not enough viewers on this server to compare tastes yet.",
    not_enough_plays: "Watch a little more this year and your taste twin will turn up.",
};

/** Copy for a visible card without a match. */
export const tasteUnavailableCopy = (data: TasteResponse): string =>
    UNAVAILABLE_COPY[data.reason ?? "pool_too_small"] ?? UNAVAILABLE_COPY.pool_too_small;
