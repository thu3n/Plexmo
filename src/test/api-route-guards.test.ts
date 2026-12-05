import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { PUBLIC_API_PATHS } from "@/lib/middleware-paths";

/**
 * Static guard coverage. Middleware is the outer gate, but it only proves a
 * caller has *a* session — it cannot tell an owner from an invited viewer, and
 * a matcher exemption or a setup-mode branch can take it out of the path
 * entirely. Every route therefore has to make its own authorization decision.
 *
 * A new unguarded route fails here instead of waiting for the next audit.
 */

const APP_ROOT = resolve(__dirname, "..", "app");

const GUARD_MARKERS = [
    "requireOwner",
    "requireSession",
    "authorizeApiKeyOrSession",
    "validateApiKey",
    "isOwnerLike",
    "verifyToken",
];

/**
 * Routes deliberately reachable WITHOUT a session. Each either needs to answer
 * before a session can exist, or validates its own bearer token. Middleware
 * must agree — see the PUBLIC_API_PATHS assertion below.
 */
const PUBLIC_ROUTES = new Set([
    "/api/auth/logout", // clears the cookie; nothing to authorize
    "/api/setup/status", // middleware bootstraps from this
    "/api/health", // liveness probe for Docker/uptime monitors; returns {status} only
    "/api/invites/validate", // the invite token is the credential
]);

/**
 * Public routes whose credential is a share token resolved by
 * resolveShareToken (hash lookup + expiry + revocation + kill switch +
 * creator re-authorization). They must call it — asserted below.
 */
const TOKEN_ROUTES = new Set([
    "/api/share/view",
    "/api/share/image",
]);

/**
 * Routes where middleware's session check IS the whole authorization story:
 * they expose nothing beyond what any authenticated user may already see, and
 * touch neither instance data nor credentials.
 */
const SESSION_ONLY_ROUTES = new Set([
    "/api/version", // build metadata only
    "/api/avatar-fallback", // initials SVG generated from the ?name param
]);

const EXEMPT_ROUTES = new Set([...PUBLIC_ROUTES, ...TOKEN_ROUTES, ...SESSION_ONLY_ROUTES]);

const collectRouteFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) return collectRouteFiles(full);
        return entry.name === "route.ts" ? [full] : [];
    });

/** File path -> request path, e.g. src/app/api/jobs/route.ts -> /api/jobs */
const toRoutePath = (file: string): string =>
    `/${file
        .slice(APP_ROOT.length + 1)
        .split(sep)
        .slice(0, -1)
        .join("/")}`.replace(/\/$/, "");

const MIDDLEWARE_SOURCE = readFileSync(resolve(__dirname, "..", "middleware.ts"), "utf8");

/**
 * Path prefixes the middleware matcher excludes, read from the negative
 * lookahead in middleware.ts so the test follows the real config. The
 * lookahead is a PREFIX test: everything below an excluded path skips
 * middleware too.
 */
const matcherExclusions = (): string[] => {
    const lookahead = MIDDLEWARE_SOURCE.match(/\(\?!([^)]*)\)/);
    if (!lookahead) throw new Error("middleware matcher lookahead not found");
    return lookahead[1].split("|").map((entry) => `/${entry}`);
};

const MUTATING_EXPORT = /export\s+(async\s+)?(function|const)\s+(POST|PUT|PATCH|DELETE)\b/;

describe("API route authorization coverage", () => {
    // Walks all of src/app, not just src/app/api: route handlers also live
    // under page namespaces (/library/metadata/[...path]), and the api-only
    // sweep is exactly why the image proxy there kept leaking a Plex token.
    const routeFiles = collectRouteFiles(APP_ROOT);

    it("finds the API routes", () => {
        expect(routeFiles.length).toBeGreaterThan(40);
    });

    it("covers route handlers outside /api too", () => {
        expect(routeFiles.map(toRoutePath)).toContain("/library/metadata/[...path]");
    });

    it("every route either authorizes or is a documented public route", () => {
        const unguarded = routeFiles
            .filter((file) => {
                const source = readFileSync(file, "utf8");
                return !GUARD_MARKERS.some((marker) => source.includes(marker));
            })
            .map(toRoutePath)
            .filter((route) => !EXEMPT_ROUTES.has(route));

        expect(unguarded).toEqual([]);
    });

    it("keeps the exemption lists honest — every entry still exists", () => {
        const routes = new Set(routeFiles.map(toRoutePath));
        for (const exempt of EXEMPT_ROUTES) {
            expect(routes).toContain(exempt);
        }
    });

    it("middleware agrees on which routes need no session", () => {
        // Drift here is silent: a route listed as public in this file but
        // absent from PUBLIC_API_PATHS reads as unauthenticated while
        // middleware actually 307s it — which is how /api/image ended up
        // documented as a login-shell route it could never serve.
        for (const publicRoute of [...PUBLIC_ROUTES, ...TOKEN_ROUTES]) {
            expect(PUBLIC_API_PATHS.has(publicRoute)).toBe(true);
        }
        for (const sessionOnly of SESSION_ONLY_ROUTES) {
            expect(PUBLIC_API_PATHS.has(sessionOnly)).toBe(false);
        }
    });

    it("token routes resolve their share token and export no mutations", () => {
        const byRoute = new Map(routeFiles.map((file) => [toRoutePath(file), file]));
        for (const route of TOKEN_ROUTES) {
            const source = readFileSync(byRoute.get(route) as string, "utf8");
            expect(source).toContain("resolveShareToken(");
            expect(MUTATING_EXPORT.test(source)).toBe(false);
        }
    });

    it("personal-data routes use requireSession (never admit API keys)", () => {
        const personal = routeFiles
            .map(toRoutePath)
            .filter((route) => /^\/api\/stats\/wrapped\/(taste|consent|shares)/.test(route));
        expect(personal.length).toBeGreaterThanOrEqual(4);
        for (const route of personal) {
            const file = routeFiles.find((f) => toRoutePath(f) === route) as string;
            const source = readFileSync(file, "utf8");
            expect(source).toContain("requireSession");
            expect(source).not.toContain("authorizeApiKeyOrSession");
        }
    });

    it("matcher-excluded mutating routes run the CSRF check themselves", () => {
        const exclusions = matcherExclusions();
        expect(exclusions).toContain("/api/settings/import/plexmo");
        const excluded = routeFiles.filter((file) => {
            const route = toRoutePath(file);
            return exclusions.some((prefix) => route.startsWith(prefix));
        });
        expect(excluded.length).toBeGreaterThan(0);
        const unprotected = excluded
            .filter((file) => {
                const source = readFileSync(file, "utf8");
                return MUTATING_EXPORT.test(source) && !/enforceSameOrigin|checkSameOrigin/.test(source);
            })
            .map(toRoutePath);
        expect(unprotected).toEqual([]);
    });
});
