import type { WrappedData } from "@/lib/stats/wrapped";
import type { PublicSharePayload } from "@/lib/stats/wrapped-share-payload";
import type { PersonalityId } from "@/lib/stats/wrapped-personality";
import { withBase } from "@/lib/base-path";
import { buildThumbUrl } from "@/features/stats/lib/top-media-list";
import { formatWrappedHours } from "./wrapped-format";
import { PERSONALITY_COPY } from "./personality-copy";

/**
 * One shape for the year-end summary, whether it comes from the signed-in
 * Rewind (WrappedData) or a public share snapshot (PublicSharePayload), so the
 * summary view and the share-image layout are written once.
 */

export type SummaryTitle = { title: string; poster: string | null };

export type SummaryModel = {
    year: number;
    userName: string;
    hours: { value: string; unit: string };
    plays: number;
    topShow: SummaryTitle | null;
    topMovie: SummaryTitle | null;
    topGenre: string | null;
    /** Archetype display name ("The Night Owl"). */
    personality: string | null;
    streakDays: number | null;
};

/** Poster size requested for the summary — large enough for the 1080-wide share image. */
export const SUMMARY_POSTER_PX = { w: 360, h: 540 } as const;

const personalityName = (id: string | null | undefined): string | null =>
    id && Object.hasOwn(PERSONALITY_COPY, id) ? PERSONALITY_COPY[id as PersonalityId].name : null;

export const summaryFromWrapped = (data: WrappedData): SummaryModel => {
    const title = (t: WrappedData["topShows"][number] | undefined): SummaryTitle | null =>
        t ? { title: String(t.title), poster: buildThumbUrl(t.thumb, SUMMARY_POSTER_PX) } : null;
    return {
        year: data.year,
        userName: data.userName,
        hours: formatWrappedHours(data.totals.seconds),
        plays: data.totals.plays,
        topShow: title(data.topShows[0]),
        topMovie: title(data.topMovies[0]),
        topGenre: data.genres?.[0]?.genre ?? null,
        personality: personalityName(data.personality?.id),
        streakDays: data.longestStreak?.days ?? null,
    };
};

/** Public poster URL: the share token plus an index into the snapshot's own image list. */
export const shareImageUrl = (token: string, index: number, size: { w: number; h: number } = SUMMARY_POSTER_PX): string => {
    const params = new URLSearchParams({ t: token, i: String(index), w: String(size.w), h: String(size.h) });
    return withBase(`/api/share/image?${params}`);
};

export const summaryFromShare = (payload: PublicSharePayload, token: string): SummaryModel => {
    const title = (t: PublicSharePayload["topShows"][number] | undefined): SummaryTitle | null =>
        t ? { title: t.title, poster: t.image === null ? null : shareImageUrl(token, t.image) } : null;
    return {
        year: payload.year,
        userName: payload.userName,
        hours: formatWrappedHours(payload.totals.seconds),
        plays: payload.totals.plays,
        topShow: title(payload.topShows[0]),
        topMovie: title(payload.topMovies[0]),
        topGenre: payload.topGenre,
        personality: personalityName(payload.personality),
        streakDays: payload.longestStreakDays,
    };
};
