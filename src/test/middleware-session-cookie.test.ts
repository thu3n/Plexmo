// @vitest-environment node
/**
 * Session-cookie handling in middleware: legacy `token` migration, never
 * deleting a foreign (unverifiable) `token`, CSRF and HSTS at the edge.
 */
import { describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const VALID = "valid-jwt";
vi.mock("@/lib/jwt", () => ({
    verifyToken: vi.fn(async (token: string) =>
        token === VALID ? { id: "1", username: "u", email: "u@x", thumb: "", accessToken: "", role: "owner" } : null,
    ),
}));

import { middleware } from "@/middleware";

const makeRequest = (
    pathname: string,
    cookies: Record<string, string>,
    { method = "GET", headers = {} }: { method?: string; headers?: Record<string, string> } = {},
) =>
    ({
        nextUrl: { pathname },
        url: `http://127.0.0.1:3000${pathname}`,
        method,
        headers: new Headers(headers),
        cookies: {
            get: (name: string) => (cookies[name] === undefined ? undefined : { name, value: cookies[name] }),
        },
    }) as unknown as NextRequest;

const CONFIGURED = { plexmo_setup: "true" };
const setCookies = (res: Response) => res.headers.getSetCookie();

describe("middleware session cookies", () => {
    it("re-issues a verified legacy token as plexmo_session and deletes the legacy one at /", async () => {
        const res = await middleware(makeRequest("/api/dashboard", { ...CONFIGURED, token: VALID }));
        expect(res.status).toBe(200);
        const cookies = setCookies(res);
        expect(cookies.some((c) => c.startsWith(`plexmo_session=${VALID}`))).toBe(true);
        const legacy = cookies.find((c) => c.startsWith("token="));
        expect(legacy).toMatch(/Max-Age=0/);
        expect(legacy).toMatch(/Path=\/(;|$)/);
    });

    it("ignores and NEVER deletes an unverifiable legacy token (may be a neighbour app's)", async () => {
        const res = await middleware(makeRequest("/api/dashboard", { ...CONFIGURED, token: "foreign" }));
        expect(res.status).toBe(401);
        expect(setCookies(res).some((c) => c.startsWith("token="))).toBe(false);
    });

    it("deletes its own unverifiable plexmo_session", async () => {
        const res = await middleware(makeRequest("/api/dashboard", { ...CONFIGURED, plexmo_session: "expired" }));
        expect(res.status).toBe(401);
        const own = setCookies(res).find((c) => c.startsWith("plexmo_session="));
        expect(own).toMatch(/Max-Age=0/);
    });

    it("accepts a valid plexmo_session without touching anything else", async () => {
        const res = await middleware(
            makeRequest("/api/dashboard", { ...CONFIGURED, plexmo_session: VALID, token: "foreign" }),
        );
        expect(res.status).toBe(200);
        expect(setCookies(res)).toEqual([]);
    });

    it("drops a verified legacy leftover next to a valid new cookie", async () => {
        const res = await middleware(makeRequest("/api/dashboard", { ...CONFIGURED, plexmo_session: VALID, token: VALID }));
        expect(setCookies(res).find((c) => c.startsWith("token="))).toMatch(/Max-Age=0/);
    });

    it("blocks a cross-site POST before auth runs", async () => {
        const res = await middleware(
            makeRequest("/api/auth/plex", {}, { method: "POST", headers: { "sec-fetch-site": "cross-site" } }),
        );
        expect(res.status).toBe(403);
    });

    it("lets a same-origin POST through to the route", async () => {
        const res = await middleware(
            makeRequest("/api/auth/plex", CONFIGURED, { method: "POST", headers: { "sec-fetch-site": "same-origin" } }),
        );
        expect(res.status).toBe(200);
    });

    it("sends HSTS without preload at the domain root", async () => {
        const res = await middleware(makeRequest("/api/health", {}));
        expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains");
    });
});
