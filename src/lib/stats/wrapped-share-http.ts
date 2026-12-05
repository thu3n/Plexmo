import { NextResponse } from "next/server";
import { clientKeyFromRequest } from "../client-key";
import { createFixedWindowLimiter } from "../rate-limit";

/**
 * HTTP plumbing for the PUBLIC share routes (/api/share/view, /api/share/image):
 * privacy headers, the single not-found answer, and the lookup limiter.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
export const SHARE_LOOKUPS_PER_CLIENT_PER_MINUTE = 30;
export const SHARE_LOOKUPS_GLOBAL_PER_MINUTE = 600;
export const SHARE_CREATES_PER_ACCOUNT_PER_HOUR = 10;

export const SHARE_RESPONSE_HEADERS: Record<string, string> = {
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
};

const NOT_FOUND_BODY = { error: "Not found" };

const lookupLimiter = createFixedWindowLimiter({
    windowMs: MINUTE_MS,
    maxPerKey: SHARE_LOOKUPS_PER_CLIENT_PER_MINUTE,
    maxGlobal: SHARE_LOOKUPS_GLOBAL_PER_MINUTE,
});

const createLimiter = createFixedWindowLimiter({ windowMs: HOUR_MS, maxPerKey: SHARE_CREATES_PER_ACCOUNT_PER_HOUR });

export const withShareHeaders = <T extends NextResponse>(response: T): T => {
    for (const [name, value] of Object.entries(SHARE_RESPONSE_HEADERS)) response.headers.set(name, value);
    return response;
};

/** Every failure — bad format, unknown, expired, revoked, disabled, bad index — looks the same. */
export const shareNotFound = (): NextResponse => withShareHeaders(NextResponse.json(NOT_FOUND_BODY, { status: 404 }));

export const shareRateLimited = (): NextResponse =>
    withShareHeaders(NextResponse.json({ error: "Too many requests" }, { status: 429 }));

export const allowShareLookup = (request: { headers: Pick<Headers, "get"> }): boolean => lookupLimiter.allow(clientKeyFromRequest(request));

export const allowShareCreate = (accountId: string): boolean => createLimiter.allow(accountId);

/** Test hook: windows are module state. */
export const resetShareLimiters = (): void => {
    lookupLimiter.reset();
    createLimiter.reset();
};
