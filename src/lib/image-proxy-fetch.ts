import { allowedImageContentType } from "@/lib/image-proxy-paths";

/**
 * Upstream image fetch with the proxy's safety limits: timeout over the whole
 * exchange (headers AND body), no blind redirect following, a byte cap
 * enforced on Content-Length and again while streaming, and a raster
 * content-type allowlist.
 */

export const IMAGE_FETCH_TIMEOUT_MS = 10_000;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const BAD_GATEWAY = 502;
const REDIRECT_MIN = 300;
const REDIRECT_MAX = 399;

export type FetchedImage =
    | { ok: true; bytes: Buffer; contentType: string }
    | { ok: false; status: number; message: string };

export type ImageFetchOptions = {
    /**
     * Decides whether a redirect target may be followed. Omitted = redirects
     * are refused (PMS: a redirect would carry the admin-token request
     * somewhere we did not vet).
     */
    allowRedirectTo?: (url: string) => boolean;
    maxBytes?: number;
};

const failure = (status: number, message: string): FetchedImage => ({ ok: false, status, message });

/** Reads the body up to maxBytes; null when the cap is exceeded. */
async function readCapped(response: Response, maxBytes: number): Promise<Buffer | null> {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
        await response.body?.cancel();
        return null;
    }
    if (!response.body) return Buffer.alloc(0);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel();
            return null;
        }
        chunks.push(value);
    }
    return Buffer.concat(chunks);
}

const isRedirect = (status: number) => status >= REDIRECT_MIN && status <= REDIRECT_MAX;

export async function fetchUpstreamImage(url: string, options: ImageFetchOptions = {}): Promise<FetchedImage> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
    try {
        let current = url;
        for (let hop = 0; ; hop++) {
            const response = await fetch(current, {
                headers: { Accept: "image/*" },
                signal: controller.signal,
                redirect: "manual",
            });
            if (isRedirect(response.status)) {
                await response.body?.cancel();
                const location = response.headers.get("location");
                const next = location ? new URL(location, current).toString() : null;
                if (!next || hop >= MAX_REDIRECTS || !options.allowRedirectTo?.(next)) {
                    return failure(BAD_GATEWAY, "Upstream redirect refused");
                }
                current = next;
                continue;
            }
            if (!response.ok) {
                await response.body?.cancel();
                return failure(response.status, `Failed to fetch image: ${response.status}`);
            }
            const contentType = allowedImageContentType(response.headers.get("content-type"));
            if (!contentType) {
                await response.body?.cancel();
                return failure(BAD_GATEWAY, "Unsupported image type");
            }
            const bytes = await readCapped(response, options.maxBytes ?? MAX_IMAGE_BYTES);
            if (!bytes) return failure(BAD_GATEWAY, "Image too large");
            return { ok: true, bytes, contentType };
        }
    } finally {
        clearTimeout(timer);
    }
}
