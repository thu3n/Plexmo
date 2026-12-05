import { NextResponse } from "next/server";
import { getServerById } from "@/lib/servers";
import { getCachedImage, imageCacheKey, makeImageEtag, setCachedImage } from "@/lib/image-cache";
import { isAllowedExternalImageUrl } from "@/lib/avatar";
import { canAccessServer, type AccessScope } from "@/lib/authz";
import { buildPmsImageUrls, isAllowedPmsPath } from "@/lib/image-proxy-paths";
import { fetchUpstreamImage, type FetchedImage } from "@/lib/image-proxy-fetch";
import { Logger } from "@/lib/logger";

/**
 * Shared image proxy: cache, upstream fetch (PMS photo transcoder with raw
 * fallback, or an allowlisted plex.tv URL) and the response headers. Used by
 * /api/image, the legacy /library/metadata proxy, and any route that has
 * already decided WHICH image a caller may see (e.g. a public share link).
 */

/** Per-user content (scoped servers, private avatars): never in a shared cache. */
export const IMAGE_CACHE_CONTROL = "private, max-age=86400";
const EXTERNAL_CACHE_SCOPE = "external";

export type ImageUpstream =
    | { kind: "external"; url: string }
    | { kind: "pms"; serverId: string; path: string };

export type ImageRequestCheck =
    | { ok: true; upstream: ImageUpstream }
    | { ok: false; status: number; message: string };

/**
 * Validates a caller-supplied image reference against the caller's scope.
 * Cheap and DB-free, so it runs BEFORE the cache lookup — a cached entry must
 * never be served to someone outside the server's scope.
 */
export function checkImageRequest(path: string, serverId: string | null, scope: AccessScope): ImageRequestCheck {
    if (path.startsWith("http")) {
        // plex.tv avatars only — no credentials involved. Full PMS URLs from
        // the client are rejected to prevent token leakage.
        return isAllowedExternalImageUrl(path)
            ? { ok: true, upstream: { kind: "external", url: path } }
            : { ok: false, status: 403, message: "External URLs not allowed" };
    }
    if (!serverId) return { ok: false, status: 400, message: "Missing path or serverId" };
    if (!isAllowedPmsPath(path)) return { ok: false, status: 400, message: "Path not allowed" };
    if (!canAccessServer(scope, serverId)) return { ok: false, status: 403, message: "Forbidden" };
    return { ok: true, upstream: { kind: "pms", serverId, path } };
}

export type ServeImageOptions = { w?: number; h?: number; ifNoneMatch: string | null };

type ImageEntry = { bytes: Buffer; contentType: string; etag: string };

function imageResponse(entry: ImageEntry, ifNoneMatch: string | null): NextResponse {
    const headers: Record<string, string> = {
        ETag: entry.etag,
        "Cache-Control": IMAGE_CACHE_CONTROL,
        "X-Content-Type-Options": "nosniff",
    };
    if (ifNoneMatch && ifNoneMatch === entry.etag) {
        return new NextResponse(null, { status: 304, headers });
    }
    return new NextResponse(new Uint8Array(entry.bytes), {
        headers: { ...headers, "Content-Type": entry.contentType },
    });
}

const textResponse = (status: number, message: string) => new NextResponse(message, { status });

async function fetchPms(upstream: Extract<ImageUpstream, { kind: "pms" }>, w?: number, h?: number) {
    const server = await getServerById(upstream.serverId);
    if (!server) return { ok: false, status: 404, message: "Server not found" } as const;
    const urls = buildPmsImageUrls(server.baseUrl, server.token, upstream.path, w, h);
    if (!urls) return { ok: false, status: 400, message: "Path not allowed" } as const;
    // Prefer the transcoded thumb; fall back to the raw original if the
    // transcoder rejects the path (older PMS versions, odd art types).
    if (urls.transcodeUrl) {
        const transcoded = await fetchUpstreamImage(urls.transcodeUrl);
        if (transcoded.ok) return transcoded;
    }
    return fetchUpstreamImage(urls.targetUrl);
}

/**
 * Serves an ALREADY-AUTHORIZED upstream reference (see checkImageRequest, or
 * a route that resolved the reference from trusted stored data).
 */
export async function serveProxiedImage(upstream: ImageUpstream, options: ServeImageOptions): Promise<NextResponse> {
    const { w, h, ifNoneMatch } = options;
    const cacheKey =
        upstream.kind === "pms"
            ? imageCacheKey(upstream.serverId, upstream.path, w, h)
            : imageCacheKey(EXTERNAL_CACHE_SCOPE, upstream.url, w, h);
    const cached = getCachedImage(cacheKey);
    if (cached) return imageResponse(cached, ifNoneMatch);

    try {
        // The PMS photo transcoder cannot resize a foreign absolute URL, so
        // external images are proxied as-is; their redirects must stay on
        // the same allowlist.
        const fetched: FetchedImage =
            upstream.kind === "pms"
                ? await fetchPms(upstream, w, h)
                : await fetchUpstreamImage(upstream.url, { allowRedirectTo: isAllowedExternalImageUrl });
        if (!fetched.ok) return textResponse(fetched.status, fetched.message);

        const entry = { bytes: fetched.bytes, contentType: fetched.contentType, etag: makeImageEtag(fetched.bytes) };
        setCachedImage(cacheKey, entry);
        return imageResponse(entry, ifNoneMatch);
    } catch (error) {
        Logger.error("Image proxy error:", error);
        return textResponse(500, "Internal Server Error");
    }
}
