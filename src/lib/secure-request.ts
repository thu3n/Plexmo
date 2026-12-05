import { firstHeaderValue, parseForwarded } from "@/lib/forwarded";

/**
 * Should cookies issued for this request carry `Secure`?
 *
 * `COOKIE_SECURE=auto|true|false` (default auto). Auto trusts any of the three
 * places a TLS-terminating proxy may report https: the request URL itself,
 * the first `X-Forwarded-Proto` entry, or `Forwarded: proto=`. A spoofed
 * "https" on plain HTTP only makes the browser drop the cookie — the failure
 * mode is "cannot log in", never a weaker cookie — so trusting it is safe.
 * Plain-HTTP LAN installs keep working because none of them say https.
 */
export type CookieSecureMode = "auto" | "true" | "false";

export function parseCookieSecureMode(raw: string | undefined): CookieSecureMode {
    const value = raw?.trim().toLowerCase();
    return value === "true" || value === "false" ? value : "auto";
}

type RequestLike = { url: string; headers: Pick<Headers, "get"> };

const HTTPS = "https";

export function isSecureRequest(
    req: RequestLike,
    mode: CookieSecureMode = parseCookieSecureMode(process.env.COOKIE_SECURE),
): boolean {
    if (mode === "true") return true;
    if (mode === "false") return false;
    if (new URL(req.url).protocol === `${HTTPS}:`) return true;
    if (firstHeaderValue(req.headers, "x-forwarded-proto")?.toLowerCase() === HTTPS) return true;
    return parseForwarded(req.headers).proto === HTTPS;
}
