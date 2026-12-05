// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/servers", () => ({
    getServerById: vi.fn(async (id: string) =>
        id === "srv-a" ? { id, baseUrl: "http://pms.local:32400", token: "admin-token" } : null,
    ),
}));

import { checkImageRequest, serveProxiedImage, IMAGE_CACHE_CONTROL } from "@/lib/image-proxy";
import { fetchUpstreamImage, MAX_IMAGE_BYTES } from "@/lib/image-proxy-fetch";
import { allowedImageContentType } from "@/lib/image-proxy-paths";
import { clearImageCache } from "@/lib/image-cache";
import type { AccessScope } from "@/lib/authz";

const OWNER: AccessScope = { role: "owner", serverIds: "all" };
const SCOPED: AccessScope = { role: "viewer", serverIds: ["srv-b"] };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

const fetchMock = vi.fn();

beforeEach(() => {
    clearImageCache();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const image = (type = "image/png", body: BodyInit = PNG, headers: Record<string, string> = {}) =>
    new Response(body, { status: 200, headers: { "content-type": type, ...headers } });

describe("checkImageRequest", () => {
    it("accepts allowlisted PMS paths within scope", () => {
        expect(checkImageRequest("/library/metadata/1/thumb/2", "srv-a", OWNER).ok).toBe(true);
    });

    it("refuses servers outside the caller's scope (before any cache lookup)", () => {
        expect(checkImageRequest("/library/metadata/1/thumb/2", "srv-a", SCOPED)).toEqual({
            ok: false,
            status: 403,
            message: "Forbidden",
        });
    });

    it("refuses %2e%2e traversal", () => {
        const check = checkImageRequest("/library/metadata/%2e%2e/%2e%2e/accounts/thumb", "srv-a", OWNER);
        expect(check.ok).toBe(false);
    });

    it("refuses non-plex.tv absolute URLs", () => {
        expect(checkImageRequest("https://evil.example/a.png", null, OWNER).ok).toBe(false);
    });
});

describe("fetchUpstreamImage hardening", () => {
    it("refuses redirects by default (PMS)", async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "http://evil/" } }));
        const result = await fetchUpstreamImage("http://pms.local/x");
        expect(result).toMatchObject({ ok: false, status: 502 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
    });

    it("follows redirects only to allowed targets", async () => {
        fetchMock
            .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://cdn.plex.tv/a.png" } }))
            .mockResolvedValueOnce(image());
        const ok = await fetchUpstreamImage("https://plex.tv/a", { allowRedirectTo: (u) => u.includes("plex.tv") });
        expect(ok.ok).toBe(true);

        fetchMock.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://evil.example/" } }));
        const refused = await fetchUpstreamImage("https://plex.tv/a", { allowRedirectTo: (u) => u.includes("plex.tv") });
        expect(refused.ok).toBe(false);
    });

    it("refuses an oversized Content-Length", async () => {
        fetchMock.mockResolvedValueOnce(image("image/png", PNG, { "content-length": String(MAX_IMAGE_BYTES + 1) }));
        expect(await fetchUpstreamImage("http://pms.local/x")).toMatchObject({ ok: false, message: "Image too large" });
    });

    it("refuses an oversized streamed body without Content-Length", async () => {
        const big = new Uint8Array(64);
        fetchMock.mockResolvedValueOnce(image("image/png", big));
        expect(await fetchUpstreamImage("http://pms.local/x", { maxBytes: 32 })).toMatchObject({ ok: false });
    });

    it("refuses SVG and HTML content types", async () => {
        fetchMock.mockResolvedValueOnce(image("image/svg+xml"));
        expect((await fetchUpstreamImage("http://pms.local/x")).ok).toBe(false);
        fetchMock.mockResolvedValueOnce(image("text/html; charset=utf-8"));
        expect((await fetchUpstreamImage("http://pms.local/x")).ok).toBe(false);
    });

    it("normalises allowed content types", () => {
        expect(allowedImageContentType("IMAGE/JPEG; q=1")).toBe("image/jpeg");
        expect(allowedImageContentType("image/jpg")).toBe("image/jpeg");
        expect(allowedImageContentType(null)).toBeNull();
    });
});

describe("serveProxiedImage", () => {
    it("serves with private caching and nosniff, never reflecting the upstream type raw", async () => {
        fetchMock.mockResolvedValueOnce(image("image/png; charset=binary"));
        const res = await serveProxiedImage(
            { kind: "pms", serverId: "srv-a", path: "/library/metadata/1/thumb/2" },
            { ifNoneMatch: null },
        );
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe("image/png");
        expect(res.headers.get("cache-control")).toBe(IMAGE_CACHE_CONTROL);
        expect(res.headers.get("cache-control")).toMatch(/^private/);
        expect(res.headers.get("x-content-type-options")).toBe("nosniff");
        const upstream = new URL(String(fetchMock.mock.calls[0][0]));
        expect(upstream.pathname).toBe("/library/metadata/1/thumb/2");
    });

    it("falls back to the original when the transcoder fails", async () => {
        fetchMock.mockResolvedValueOnce(new Response("no", { status: 500 })).mockResolvedValueOnce(image());
        const res = await serveProxiedImage(
            { kind: "pms", serverId: "srv-a", path: "/library/metadata/1/thumb/2" },
            { w: 100, h: 150, ifNoneMatch: null },
        );
        expect(res.status).toBe(200);
        expect(String(fetchMock.mock.calls[0][0])).toContain("/photo/:/transcode");
    });

    it("answers 304 on a matching ETag from cache", async () => {
        fetchMock.mockResolvedValueOnce(image());
        const upstream = { kind: "pms", serverId: "srv-a", path: "/library/metadata/1/thumb/3" } as const;
        const first = await serveProxiedImage(upstream, { ifNoneMatch: null });
        const etag = first.headers.get("etag");
        const second = await serveProxiedImage(upstream, { ifNoneMatch: etag });
        expect(second.status).toBe(304);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("404s an unknown server", async () => {
        const res = await serveProxiedImage(
            { kind: "pms", serverId: "nope", path: "/library/metadata/1/thumb/2" },
            { ifNoneMatch: null },
        );
        expect(res.status).toBe(404);
    });
});
