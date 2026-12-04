/**
 * Build-side handling of the URL_BASE setting (sub-path reverse proxying).
 * Imported by next.config.ts, so it must stay dependency-free.
 */

/** Docker images are built with this basePath; scripts/docker-entrypoint.sh
 * replaces it with the runtime URL_BASE (or removes it) at container start. */
export const URL_BASE_PLACEHOLDER = "/__PLEXMO_BASE__";

// Path segments only: the value is spliced into JS, HTML and route regexes by
// the entrypoint, so anything beyond URL-safe segment characters is refused.
const URL_BASE_PATTERN = /^(\/[A-Za-z0-9._-]+)+$/;

/** "plexmo/", "/plexmo", " /plexmo/ " → "/plexmo"; "", "/" → "". Throws on anything else. */
export function normalizeUrlBase(raw: string | undefined): string {
    const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
    if (trimmed === "") return "";
    const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    if (!URL_BASE_PATTERN.test(withSlash)) {
        throw new Error(`Invalid URL_BASE "${raw}": use a path like /plexmo (letters, digits, . _ - and /).`);
    }
    return withSlash;
}
