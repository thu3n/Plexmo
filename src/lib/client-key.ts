/**
 * Rate-limit key for the calling client.
 *
 * `X-Forwarded-For` is client-controlled except for the entries our own
 * proxies append on the RIGHT. With `TRUST_PROXY_HOPS=N` (default 1) the key
 * is the Nth entry from the right — the address the outermost trusted proxy
 * saw. The left-most entry (the old behaviour) is whatever the client typed.
 *
 * `CF-Connecting-IP` is only honoured with `TRUST_CF_CONNECTING_IP=true`:
 * without Cloudflare in front, any client can set it.
 *
 * Without a usable header every caller shares one "direct" bucket — exposed
 * directly, Plexmo cannot tell clients apart, and a shared bucket fails safe.
 */

export const DIRECT_CLIENT_KEY = "direct";
const DEFAULT_TRUST_PROXY_HOPS = 1;

type ClientKeyEnv = Record<string, string | undefined>;

export function parseTrustProxyHops(raw: string | undefined): number {
    if (raw === undefined || raw.trim() === "") return DEFAULT_TRUST_PROXY_HOPS;
    const hops = Number(raw);
    return Number.isInteger(hops) && hops >= 0 ? hops : DEFAULT_TRUST_PROXY_HOPS;
}

export function clientKeyFromRequest(
    request: { headers: Pick<Headers, "get"> },
    env: ClientKeyEnv = process.env,
): string {
    if (env.TRUST_CF_CONNECTING_IP?.trim().toLowerCase() === "true") {
        const cfIp = request.headers.get("cf-connecting-ip")?.trim();
        if (cfIp) return cfIp;
    }

    const hops = parseTrustProxyHops(env.TRUST_PROXY_HOPS);
    if (hops === 0) return DIRECT_CLIENT_KEY;

    const entries = (request.headers.get("x-forwarded-for") ?? "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    if (entries.length === 0) return DIRECT_CLIENT_KEY;

    // Fewer entries than trusted hops: the left-most is the furthest address
    // any trusted proxy recorded.
    return entries[Math.max(0, entries.length - hops)];
}
