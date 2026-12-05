import { isAllowedPmsPath } from "../image-proxy-paths";
import type { WrappedData } from "./wrapped";
import type { ThumbRef } from "./media-thumbs";
import type { WrappedTitle } from "./wrapped-titles";

/**
 * Frozen, allowlisted snapshot of one Rewind for a public share link. Built
 * field by field (never by spreading WrappedData), so a field added to the
 * Rewind later cannot leak into old or new links by accident.
 *
 * Never included: server ids/names, rank, ratingKeys/mediaIds, IPs, devices,
 * other users, taste data, serverSummary, Plex paths. Posters are referenced
 * by index into `images`, which is server-internal: the public view strips it
 * and /api/share/image resolves an index to the stored upstream reference.
 */

export const SHARE_PAYLOAD_VERSION = 1;
export const SHARE_TOP_TITLES = 3;
export const SHARE_TOP_CAST = 3;

/** Upstream poster reference, server-internal only. */
export type ShareImageRef = { serverId: string; path: string };

export type ShareTitle = { title: string; year: number | null; image: number | null };

export type SharePayload = {
    version: typeof SHARE_PAYLOAD_VERSION;
    userName: string;
    year: number;
    totals: { plays: number; seconds: number; activeDays: number; titles: number };
    topShows: ShareTitle[];
    topMovies: ShareTitle[];
    topGenre: string | null;
    personality: string | null;
    longestStreakDays: number | null;
    binge: { showTitle: string; episodes: number; image: number | null } | null;
    cast: { directors: string[]; actors: string[] } | null;
    images: ShareImageRef[];
};

/** What the public view returns: no upstream references. */
export type PublicSharePayload = Omit<SharePayload, "images">;

const imageIndexer = () => {
    const images: ShareImageRef[] = [];
    const add = (thumb: ThumbRef | null | undefined): number | null => {
        if (!thumb || !thumb.serverId || !isAllowedPmsPath(thumb.path)) return null;
        const existing = images.findIndex((i) => i.serverId === thumb.serverId && i.path === thumb.path);
        if (existing >= 0) return existing;
        images.push({ serverId: thumb.serverId, path: thumb.path });
        return images.length - 1;
    };
    return { images, add };
};

export const buildSharePayload = (wrapped: WrappedData): SharePayload => {
    const { images, add } = imageIndexer();
    const titles = (list: WrappedTitle[]): ShareTitle[] =>
        list.slice(0, SHARE_TOP_TITLES).map((t) => ({ title: String(t.title), year: t.year ?? null, image: add(t.thumb) }));
    const names = (list: { name: string }[]) => list.slice(0, SHARE_TOP_CAST).map((p) => String(p.name));
    const { totals, longestBinge, cast } = wrapped;

    return {
        version: SHARE_PAYLOAD_VERSION,
        userName: String(wrapped.userName),
        year: wrapped.year,
        totals: { plays: totals.plays, seconds: totals.seconds, activeDays: totals.activeDays, titles: totals.titles },
        topShows: titles(wrapped.topShows),
        topMovies: titles(wrapped.topMovies),
        topGenre: wrapped.genres?.[0]?.genre ?? null,
        personality: wrapped.personality?.id ?? null,
        longestStreakDays: wrapped.longestStreak?.days ?? null,
        binge: longestBinge
            ? { showTitle: String(longestBinge.showTitle), episodes: longestBinge.episodes, image: add(longestBinge.thumb) }
            : null,
        cast: cast ? { directors: names(cast.directors), actors: names(cast.actors) } : null,
        images,
    };
};

export const toPublicSharePayload = (payload: SharePayload): PublicSharePayload => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping the internal field is the point
    const { images, ...visible } = payload;
    return visible;
};
