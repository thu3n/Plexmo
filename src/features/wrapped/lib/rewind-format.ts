import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import type { WrappedYoY } from "@/lib/stats/wrapped-history";
import { withBase } from "@/lib/base-path";

/** Pure display helpers for the Rewind cards added with the v2 story. */

const PERCENT = 100;
const INITIALS_MAX = 2;

/** Index 0 = Sunday, matching wrapped.weekday. */
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAY_INITIALS = WEEKDAY_NAMES.map((d) => d.charAt(0));

/** "YYYY-MM-DD" (local) → "Mar 14". Parsed by parts so no UTC shift. */
export const shortDayLabel = (date: string): string => {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** Epoch ms → "March 14, 2021". */
export const longDateLabel = (ms: number): string =>
    new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

/** +23% / −8% / ±0% with a real minus sign. */
export const formatDeltaPct = (pct: number): string => {
    if (pct > 0) return `+${pct}%`;
    if (pct < 0) return `−${Math.abs(pct)}%`;
    return "±0%";
};

/** What this year is compared against, in words. */
export const yoyBasisLabel = (yoy: Pick<WrappedYoY, "basis">, year: number): string =>
    yoy.basis === "ytd" ? `this point in ${year - 1}` : String(year - 1);

/** 0.42 → "42%". */
export const shareLabel = (share: number): string => `${Math.round(share * PERCENT)}%`;

/** "Christopher Nolan" → "CN"; falls back to "?" for empty names. */
export const initials = (name: string): string => {
    const letters = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, INITIALS_MAX)
        .map((part) => part.charAt(0).toUpperCase())
        .join("");
    return letters || "?";
};

/**
 * Cast thumbs are absolute plex.tv URLs (the backend drops anything else);
 * they always go through the /api/image proxy, never straight to plex.tv.
 */
export const castPortraitUrl = (thumb: string | null): string | null =>
    thumb && thumb.startsWith("https://") ? withBase(`/api/image?path=${encodeURIComponent(thumb)}`) : null;

/** The server picker only matters when the owner chose per-server and there is a choice. */
export const showServerPicker = (scope: WrappedScope | null | undefined): boolean =>
    !!scope && scope.mode === "per_server" && scope.servers.length > 1;

/** /rewind → /wrapped keeping every query parameter (repeated keys included). */
export const rewindRedirectPath = (params: Record<string, string | string[] | undefined>): string => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value === undefined) continue;
        for (const v of Array.isArray(value) ? value : [value]) query.append(key, v);
    }
    const qs = query.toString();
    return qs ? `/wrapped?${qs}` : "/wrapped";
};
