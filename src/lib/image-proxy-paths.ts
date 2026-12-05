/**
 * Pure validation for the image proxy: which upstream paths, sizes and
 * content types are acceptable. No DB or network, so it is unit-testable.
 */

export const MAX_IMAGE_DIM = 1200;

/**
 * Relative paths become a PMS request carrying the server's admin token, so
 * only the image-shaped paths Plex actually emits are accepted. A bare
 * `/library/` prefix would not be enough — `/library/sections/1/all` is the
 * full library listing. Everything else PMS exposes (`/accounts`,
 * `/status/sessions`, `/:/prefs`, `/myplex/account`) is off the list entirely.
 *
 * Segments are restricted to `[A-Za-z0-9_-]`: `%2e%2e` passed the old
 * `[^/]+` class and the URL parser decoded it into `..` upstream.
 *
 * Shapes in use: `/library/metadata/<ratingKey>/thumb/<ts>` from
 * library_items.thumb and live sessions, and the `/thumb`-suffixed form
 * synthesized in src/lib/stats/media-thumbs.ts.
 */
const SEGMENT = "[A-Za-z0-9_-]+";
const PMS_IMAGE_PATH = new RegExp(
    `^/library/(metadata|sections)/${SEGMENT}/(thumb|art|banner|theme|composite)(/${SEGMENT})?$`,
);
const FORBIDDEN_PATH_CHARS = /[%?#\\.]/;

export const isAllowedPmsPath = (path: string): boolean =>
    !FORBIDDEN_PATH_CHARS.test(path) && PMS_IMAGE_PATH.test(path);

export const parseImageDim = (raw: string | null): number | undefined => {
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) return undefined;
    return Math.min(value, MAX_IMAGE_DIM);
};

export type PmsImageUrls = { targetUrl: string; transcodeUrl: string | null };

/**
 * Builds the upstream URLs through the URL API (so the token lands in its own
 * parameter), then re-checks the path AFTER normalisation: whatever the URL
 * parser did to `baseUrl + path` must still end in exactly the vetted path.
 * Returns null when it does not.
 */
export function buildPmsImageUrls(
    baseUrl: string,
    token: string,
    path: string,
    w?: number,
    h?: number,
): PmsImageUrls | null {
    if (!isAllowedPmsPath(path)) return null;
    let target: URL;
    try {
        target = new URL(`${baseUrl}${path}`);
    } catch {
        return null;
    }
    if (!target.pathname.endsWith(path) || target.search || target.hash) return null;
    target.searchParams.set("X-Plex-Token", token);

    let transcodeUrl: string | null = null;
    if (w && h) {
        // PMS photo transcoder: a poster thumb weighs kilobytes instead of
        // the full-resolution original.
        const transcode = new URL(`${baseUrl}/photo/:/transcode`);
        transcode.searchParams.set("width", String(w));
        transcode.searchParams.set("height", String(h));
        transcode.searchParams.set("minSize", "1");
        transcode.searchParams.set("upscale", "1");
        transcode.searchParams.set("url", path);
        transcode.searchParams.set("X-Plex-Token", token);
        transcodeUrl = transcode.toString();
    }
    return { targetUrl: target.toString(), transcodeUrl };
}

/** Raster formats only: SVG can carry script, HTML must never be reflected. */
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

/** Non-standard spelling some servers emit. */
const CONTENT_TYPE_ALIASES: Record<string, string> = { "image/jpg": "image/jpeg" };

/** Normalised media type when it is on the allowlist, otherwise null. */
export function allowedImageContentType(raw: string | null): string | null {
    const parsed = raw?.split(";")[0]?.trim().toLowerCase();
    const mediaType = parsed ? (CONTENT_TYPE_ALIASES[parsed] ?? parsed) : null;
    return mediaType && ALLOWED_IMAGE_TYPES.has(mediaType) ? mediaType : null;
}
