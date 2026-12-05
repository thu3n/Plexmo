import { NextResponse } from "next/server";
import { firstHeaderValue, parseForwarded } from "@/lib/forwarded";
import { hasSessionCookieHeader } from "@/lib/session-cookie";
import { Logger } from "@/lib/logger";

/**
 * Same-origin check for state-changing requests (CSRF). SameSite=Lax already
 * blocks cross-site POSTs carrying the cookie in modern browsers; this covers
 * same-SITE attackers (a neighbour app on another subdomain), older browsers,
 * and login/invite endpoints that act without a cookie.
 *
 * Runs in middleware for every matched path and must be called explicitly by
 * routes the matcher excludes (src/test/api-route-guards.test.ts enforces it).
 */

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const DEFAULT_PORT_SUFFIX = /:(80|443)$/;

type RequestLike = { method: string; headers: Pick<Headers, "get"> };

export type CsrfDecision = { allowed: true } | { allowed: false; reason: string };

const ALLOW: CsrfDecision = { allowed: true };
const deny = (reason: string): CsrfDecision => ({ allowed: false, reason });

const normalizeHost = (host: string): string => host.trim().toLowerCase().replace(DEFAULT_PORT_SUFFIX, "");

/** Optional comma-separated extra origins (e.g. a second hostname for the same instance). */
function allowedOriginMatches(origin: URL, raw: string | undefined): boolean {
    if (!raw) return false;
    return raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .some((entry) => {
            try {
                return new URL(entry).origin === origin.origin;
            } catch {
                return normalizeHost(entry) === normalizeHost(origin.host);
            }
        });
}

/** Hosts this request was addressed to, as seen directly and via proxies. */
function requestHosts(headers: Pick<Headers, "get">): string[] {
    return [headers.get("host"), firstHeaderValue(headers, "x-forwarded-host"), parseForwarded(headers).host]
        .filter((host): host is string => !!host)
        .map(normalizeHost);
}

export function checkSameOrigin(
    req: RequestLike,
    allowedOrigins: string | undefined = process.env.PLEXMO_ALLOWED_ORIGINS,
): CsrfDecision {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) return ALLOW;

    const fetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
    if (fetchSite === "same-origin") return ALLOW;
    if (fetchSite === "same-site" || fetchSite === "cross-site") return deny(`sec-fetch-site ${fetchSite}`);

    const origin = req.headers.get("origin");
    if (origin === "null") return deny("opaque origin");
    if (origin) {
        let parsed: URL;
        try {
            parsed = new URL(origin);
        } catch {
            return deny("malformed origin");
        }
        const host = normalizeHost(parsed.host);
        if (requestHosts(req.headers).includes(host) || allowedOriginMatches(parsed, allowedOrigins)) {
            return ALLOW;
        }
        return deny("origin mismatch");
    }

    // No browser provenance at all: API-key scripts and curl. Only safe when
    // there is no ambient session credential a forged request could ride on.
    return hasSessionCookieHeader(req.headers) ? deny("no origin with session cookie") : ALLOW;
}

const originHostForLog = (origin: string | null): string => {
    if (!origin) return "-";
    try {
        return new URL(origin).host;
    } catch {
        return "invalid";
    }
};

/** 403 JSON when the request fails the check, otherwise null. */
export function enforceSameOrigin(req: RequestLike, pathname: string): NextResponse | null {
    const decision = checkSameOrigin(req);
    if (decision.allowed) return null;
    Logger.warn(
        `[CSRF] Blocked ${req.method} ${pathname} (sec-fetch-site=${req.headers.get("sec-fetch-site") ?? "-"}, origin=${originHostForLog(req.headers.get("origin"))})`,
    );
    return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 });
}
