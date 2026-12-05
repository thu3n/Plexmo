import { BASE_PATH } from "@/lib/base-path";
import { isSecureRequest } from "@/lib/secure-request";

/**
 * Session and setup cookies: one place for their names, scope and flags.
 *
 * The cookies are scoped to the URL Base (`path = BASE_PATH || "/"`), so a
 * Plexmo under /plexmo neither sends its session to neighbour apps on the
 * same host nor collides with their cookies. The old generic name `token`
 * clashed with other self-hosted apps on a shared domain.
 */
export const SESSION_COOKIE = "plexmo_session";
export const SETUP_COOKIE = "plexmo_setup";

/**
 * Pre-1.4 session cookie name, always set at path "/".
 * LEGACY: the legacy-cookie branch (this constant and everything that reads
 * it) is removable after the next minor release.
 */
export const LEGACY_SESSION_COOKIE = "token";
const LEGACY_COOKIE_PATH = "/";

export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 7;
export const ONBOARDING_SESSION_MAX_AGE_S = 30 * 60;
const SETUP_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 30;

export type CookieReader = { get(name: string): { value: string } | undefined };
type RequestLike = { url: string; headers: Pick<Headers, "get"> };
type ResponseLike = {
    cookies: { set(name: string, value: string, options: CookieOptions & { maxAge: number }): unknown };
};

export type CookieOptions = {
    httpOnly: boolean;
    sameSite: "lax";
    path: string;
    secure: boolean;
};

export const cookiePath = (): string => BASE_PATH || "/";

export function sessionCookieOptions(req: RequestLike): CookieOptions {
    return { httpOnly: true, sameSite: "lax", path: cookiePath(), secure: isSecureRequest(req) };
}

export type SessionTokenRead = { token: string; legacy: boolean } | { token: null; legacy: false };

/** The current cookie wins; the legacy one is only a fallback. */
export function readSessionTokenFrom(store: CookieReader): SessionTokenRead {
    const current = store.get(SESSION_COOKIE)?.value;
    if (current) return { token: current, legacy: false };
    const legacy = store.get(LEGACY_SESSION_COOKIE)?.value;
    if (legacy) return { token: legacy, legacy: true };
    return { token: null, legacy: false };
}

export const readSessionToken = (req: { cookies: CookieReader }): SessionTokenRead =>
    readSessionTokenFrom(req.cookies);

export function setSessionCookie(
    res: ResponseLike,
    req: RequestLike,
    jwt: string,
    maxAge: number = SESSION_MAX_AGE_S,
): void {
    res.cookies.set(SESSION_COOKIE, jwt, { ...sessionCookieOptions(req), maxAge });
}

export function clearSessionCookie(res: ResponseLike, req: RequestLike): void {
    res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(req), maxAge: 0 });
}

/**
 * Deletes the legacy cookie. Callers MUST only do this after the token
 * verified against our signing key: an unverifiable `token` may belong to a
 * neighbour app on the same domain and is never ours to delete.
 */
export function deleteLegacySessionCookie(res: ResponseLike, req: RequestLike): void {
    res.cookies.set(LEGACY_SESSION_COOKIE, "", {
        ...sessionCookieOptions(req),
        path: LEGACY_COOKIE_PATH,
        maxAge: 0,
    });
}

/** Re-issues a VERIFIED legacy token under the new name. Legacy: see above. */
export function migrateLegacySessionCookie(res: ResponseLike, req: RequestLike, verifiedJwt: string): void {
    setSessionCookie(res, req, verifiedJwt);
    deleteLegacySessionCookie(res, req);
}

export function setSetupCookie(res: ResponseLike, req: RequestLike): void {
    res.cookies.set(SETUP_COOKIE, "true", { ...sessionCookieOptions(req), maxAge: SETUP_COOKIE_MAX_AGE_S });
}

export function clearSetupCookie(res: ResponseLike, req: RequestLike): void {
    res.cookies.set(SETUP_COOKIE, "", { ...sessionCookieOptions(req), maxAge: 0 });
}

/** Cookie-header test for requests without a parsed cookie jar (plain Request). */
export function hasSessionCookieHeader(headers: Pick<Headers, "get">): boolean {
    const raw = headers.get("cookie");
    if (!raw) return false;
    return raw.split(";").some((part) => {
        const name = part.split("=")[0]?.trim();
        return name === SESSION_COOKIE || name === LEGACY_SESSION_COOKIE;
    });
}
