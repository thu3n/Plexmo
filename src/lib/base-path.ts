/**
 * URL Base for serving Plexmo under a sub-path behind a reverse proxy
 * (e.g. https://example.com/plexmo). Empty when served at the domain root.
 *
 * Next.js inlines this at build time. Docker images are built with a
 * placeholder that scripts/docker-entrypoint.sh rewrites from the URL_BASE
 * env var at container start, so one image serves any base path.
 *
 * next/link, useRouter and next/navigation redirect() apply the base on their
 * own; everything that builds a raw URL — fetch, <img src>, window.location,
 * Response redirects — must go through withBase().
 */
export const BASE_PATH: string = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefix a root-relative app path ("/api/...", "/images/...") with the URL Base. */
export function withBase(path: string): string {
    return path.startsWith("/") && !path.startsWith("//") ? `${BASE_PATH}${path}` : path;
}

/** The app's root URL: "/" at the domain root, "/plexmo" under a base (no
 * trailing slash — Next redirects "/plexmo/" to "/plexmo", and a manifest
 * scope of "/plexmo/" would exclude the start page). */
export const APP_ROOT: string = BASE_PATH || "/";
