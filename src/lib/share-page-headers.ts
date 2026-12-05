/**
 * Response headers for the public Rewind share page (/share/<token>).
 * Imported by next.config.ts, so it must stay dependency-free. Mirrors
 * SHARE_RESPONSE_HEADERS on the public share API routes (asserted in
 * src/test/share-page-headers.test.ts).
 *
 * next.config `headers()` sources are basePath-relative (Next prefixes the
 * URL Base itself), and a later rule overrides an earlier one for the same
 * key — so this rule must come AFTER the app-wide "/:path*" rule to replace
 * its Referrer-Policy and X-Frame-Options.
 */

/** Exactly one segment below /share — /share itself is not public (middleware-paths.ts). */
export const SHARE_PAGE_SOURCE = "/share/:token";

export const SHARE_PAGE_HEADERS: { key: string; value: string }[] = [
    { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Cache-Control", value: "private, no-store" },
    { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
];

export const sharePageHeaderRule = () => ({ source: SHARE_PAGE_SOURCE, headers: SHARE_PAGE_HEADERS });
