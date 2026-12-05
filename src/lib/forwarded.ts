/**
 * Reverse-proxy header parsing shared by the cookie Secure decision and the
 * CSRF origin check. Pure string logic (no Node APIs) so middleware can use it.
 */

type HeaderSource = Pick<Headers, "get">;

/** First comma-separated entry of a header, trimmed; null when absent/empty. */
export function firstHeaderValue(headers: HeaderSource, name: string): string | null {
    const raw = headers.get(name);
    if (!raw) return null;
    const first = raw.split(",")[0]?.trim();
    return first || null;
}

export type ForwardedElement = { host?: string; proto?: string };

const unquote = (value: string): string => value.replace(/^"(.*)"$/, "$1");

/**
 * RFC 7239 `Forwarded` header, first element only — the one the proxy
 * closest to the client wrote. Only `host` and `proto` are used.
 */
export function parseForwarded(headers: HeaderSource): ForwardedElement {
    const raw = headers.get("forwarded");
    if (!raw) return {};
    const result: ForwardedElement = {};
    for (const pair of (raw.split(",")[0] ?? "").split(";")) {
        const eq = pair.indexOf("=");
        if (eq < 0) continue;
        const key = pair.slice(0, eq).trim().toLowerCase();
        const value = unquote(pair.slice(eq + 1).trim());
        if (!value) continue;
        if (key === "host") result.host = value;
        if (key === "proto") result.proto = value.toLowerCase();
    }
    return result;
}
