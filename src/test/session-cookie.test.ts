// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextResponse } from "next/server";
import {
    LEGACY_SESSION_COOKIE,
    SESSION_COOKIE,
    clearSessionCookie,
    hasSessionCookieHeader,
    migrateLegacySessionCookie,
    readSessionTokenFrom,
    sessionCookieOptions,
    setSessionCookie,
} from "@/lib/session-cookie";
import { isSecureRequest, parseCookieSecureMode } from "@/lib/secure-request";
import { hstsHeaderValue } from "@/lib/hsts";

const jar = (values: Record<string, string>) => ({
    get: (name: string) => (values[name] === undefined ? undefined : { value: values[name] }),
});

const req = (url: string, headers: Record<string, string> = {}) => ({ url, headers: new Headers(headers) });

const setCookieHeaders = (res: NextResponse): string[] => res.headers.getSetCookie();

describe("readSessionToken", () => {
    it("prefers plexmo_session over the legacy cookie", () => {
        expect(readSessionTokenFrom(jar({ [SESSION_COOKIE]: "new", [LEGACY_SESSION_COOKIE]: "old" }))).toEqual({
            token: "new",
            legacy: false,
        });
    });

    it("falls back to the legacy token and flags it", () => {
        expect(readSessionTokenFrom(jar({ [LEGACY_SESSION_COOKIE]: "old" }))).toEqual({ token: "old", legacy: true });
    });

    it("returns no token when neither is set", () => {
        expect(readSessionTokenFrom(jar({}))).toEqual({ token: null, legacy: false });
    });
});

describe("session cookie attributes", () => {
    it("is httpOnly, lax and scoped to the app root without a URL Base", () => {
        const options = sessionCookieOptions(req("http://lan:3000/api/auth/plex"));
        expect(options).toEqual({ httpOnly: true, sameSite: "lax", path: "/", secure: false });
    });

    it("writes the new name and never the legacy one", () => {
        const res = NextResponse.json({});
        setSessionCookie(res, req("https://plexmo.example/api/auth/plex"), "jwt", 60);
        const [header] = setCookieHeaders(res);
        expect(header).toMatch(/^plexmo_session=jwt/);
        expect(header).toMatch(/HttpOnly/i);
        expect(header).toMatch(/Secure/i);
        expect(header).toMatch(/SameSite=lax/i);
        expect(header).toMatch(/Path=\//);
    });

    it("clears only plexmo_session on logout-style clears", () => {
        const res = NextResponse.json({});
        clearSessionCookie(res, req("http://lan:3000/"));
        const headers = setCookieHeaders(res);
        expect(headers).toHaveLength(1);
        expect(headers[0]).toMatch(/^plexmo_session=;/);
        expect(headers[0]).toMatch(/Max-Age=0/);
    });

    it("migrates a verified legacy token: new cookie set, legacy deleted at path /", () => {
        const res = NextResponse.next();
        migrateLegacySessionCookie(res, req("http://lan:3000/"), "verified-jwt");
        const headers = setCookieHeaders(res);
        expect(headers.some((h) => h.startsWith("plexmo_session=verified-jwt"))).toBe(true);
        const legacy = headers.find((h) => h.startsWith("token="));
        expect(legacy).toMatch(/Max-Age=0/);
        expect(legacy).toMatch(/Path=\/(;|$)/);
    });

    it("detects session cookies from a raw Cookie header (plain Request)", () => {
        expect(hasSessionCookieHeader(new Headers({ cookie: "a=1; plexmo_session=x" }))).toBe(true);
        expect(hasSessionCookieHeader(new Headers({ cookie: "token=x" }))).toBe(true);
        expect(hasSessionCookieHeader(new Headers({ cookie: "mytoken=x; tokens=y" }))).toBe(false);
        expect(hasSessionCookieHeader(new Headers())).toBe(false);
    });
});

describe("isSecureRequest", () => {
    it("auto: secure on an https request URL", () => {
        expect(isSecureRequest(req("https://plexmo.example/"), "auto")).toBe(true);
    });

    it("auto: secure behind a TLS proxy via the first X-Forwarded-Proto", () => {
        expect(isSecureRequest(req("http://127.0.0.1:3000/", { "x-forwarded-proto": "https, http" }), "auto")).toBe(true);
        expect(isSecureRequest(req("http://127.0.0.1:3000/", { "x-forwarded-proto": "http, https" }), "auto")).toBe(false);
    });

    it("auto: secure via Forwarded: proto=https", () => {
        expect(isSecureRequest(req("http://127.0.0.1:3000/", { forwarded: 'for=1.2.3.4;proto="https";host=x' }), "auto")).toBe(true);
    });

    it("auto: plain-HTTP LAN stays non-secure", () => {
        expect(isSecureRequest(req("http://192.168.1.5:3000/"), "auto")).toBe(false);
    });

    it("COOKIE_SECURE=true/false override the detection", () => {
        expect(isSecureRequest(req("http://192.168.1.5:3000/"), "true")).toBe(true);
        expect(isSecureRequest(req("https://plexmo.example/"), "false")).toBe(false);
    });

    it("parses the env value, defaulting to auto", () => {
        expect(parseCookieSecureMode(undefined)).toBe("auto");
        expect(parseCookieSecureMode(" TRUE ")).toBe("true");
        expect(parseCookieSecureMode("false")).toBe("false");
        expect(parseCookieSecureMode("yes")).toBe("auto");
    });
});

describe("HSTS", () => {
    it("is sent at the domain root, without preload", () => {
        const value = hstsHeaderValue("");
        expect(value).toContain("max-age=");
        expect(value).not.toContain("preload");
    });

    it("is omitted under a URL Base (someone else's domain)", () => {
        expect(hstsHeaderValue("/plexmo")).toBeNull();
    });
});
