import { resolveMediaThumbs, type ThumbRef } from "./media-thumbs";

/** A title on a Wrapped card. `mediaId` is the canonical id (an episode's show). */
export type WrappedTitle = {
    mediaId: number;
    title: string;
    year: number | null;
    plays: number;
    seconds: number;
    thumb: ThumbRef | null;
};

/** Row shape the title queries select: canonical id + display fields + aggregates. */
export type TitleRow = { mediaId: number; title: string; year: number | null; plays: number; seconds: number | null };

export const toWrappedTitles = (rows: TitleRow[], thumbs: Map<number, ThumbRef>): WrappedTitle[] =>
    rows.map((r) => ({
        mediaId: r.mediaId,
        title: r.title,
        year: r.year,
        plays: r.plays,
        seconds: r.seconds ?? 0,
        thumb: thumbs.get(r.mediaId) ?? null,
    }));

/** Resolve posters (inside the scope) and map in one step — for modules with their own title list. */
export const titlesWithThumbs = (rows: TitleRow[], allowedServerIds?: string[]): WrappedTitle[] =>
    toWrappedTitles(rows, resolveMediaThumbs(rows.map((r) => r.mediaId), allowedServerIds));
