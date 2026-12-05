// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkSameOrigin, enforceSameOrigin } from "@/lib/csrf";

const req = (method: string, headers: Record<string, string> = {}) => ({ method, headers: new Headers(headers) });
const allowed = (r: ReturnType<typeof req>, extra?: string) => checkSameOrigin(r, extra).allowed;

describe("checkSameOrigin decision table", () => {
    it("never checks safe methods", () => {
        expect(allowed(req("GET", { "sec-fetch-site": "cross-site" }))).toBe(true);
        expect(allowed(req("HEAD", { origin: "https://evil.example" }))).toBe(true);
    });

    it("Sec-Fetch-Site: same-origin allows, same-site and cross-site deny", () => {
        expect(allowed(req("POST", { "sec-fetch-site": "same-origin" }))).toBe(true);
        expect(allowed(req("POST", { "sec-fetch-site": "same-site", origin: "https://a.example", host: "a.example" }))).toBe(false);
        expect(allowed(req("DELETE", { "sec-fetch-site": "cross-site" }))).toBe(false);
    });

    it("Sec-Fetch-Site wins over a matching Origin", () => {
        expect(allowed(req("PUT", { "sec-fetch-site": "cross-site", origin: "http://h", host: "h" }))).toBe(false);
    });

    it("Origin equal to Host allows", () => {
        expect(allowed(req("POST", { origin: "http://192.168.1.5:3000", host: "192.168.1.5:3000" }))).toBe(true);
    });

    it("Origin compared to X-Forwarded-Host (first entry) behind a proxy", () => {
        const headers = { origin: "https://plexmo.example.com", host: "plexmo:3000", "x-forwarded-host": "plexmo.example.com, inner" };
        expect(allowed(req("POST", headers))).toBe(true);
    });

    it("Origin compared to Forwarded: host=", () => {
        const headers = { origin: "https://plexmo.example.com", host: "plexmo:3000", forwarded: 'proto=https;host="plexmo.example.com"' };
        expect(allowed(req("PATCH", headers))).toBe(true);
    });

    it("default ports in Host do not cause a mismatch", () => {
        expect(allowed(req("POST", { origin: "https://plexmo.example.com", host: "plexmo.example.com:443" }))).toBe(true);
    });

    it("foreign Origin denies", () => {
        expect(allowed(req("POST", { origin: "https://evil.example", host: "plexmo.example.com" }))).toBe(false);
        expect(allowed(req("POST", { origin: "https://plexmo.example.com.evil", host: "plexmo.example.com" }))).toBe(false);
    });

    it("PLEXMO_ALLOWED_ORIGINS admits listed origins only", () => {
        const r = req("POST", { origin: "https://alt.example", host: "plexmo:3000" });
        expect(allowed(r, "https://alt.example, https://other.example")).toBe(true);
        expect(allowed(r, "http://alt.example")).toBe(false);
        expect(allowed(r, "alt.example")).toBe(true);
        expect(allowed(r, undefined)).toBe(false);
    });

    it("Origin: null and malformed Origin deny", () => {
        expect(allowed(req("POST", { origin: "null", host: "h" }))).toBe(false);
        expect(allowed(req("POST", { origin: "::not a url", host: "h" }))).toBe(false);
    });

    it("no Origin and no session cookie allows (API-key / curl clients)", () => {
        expect(allowed(req("POST", { host: "h", "x-api-key": "k" }))).toBe(true);
        expect(allowed(req("POST", { host: "h", cookie: "theme=dark" }))).toBe(true);
    });

    it("no Origin with a session cookie (new or legacy) denies", () => {
        expect(allowed(req("POST", { host: "h", cookie: "plexmo_session=x" }))).toBe(false);
        expect(allowed(req("POST", { host: "h", cookie: "token=x" }))).toBe(false);
    });

    it("applies to login/invite-style requests without any cookie", () => {
        expect(allowed(req("POST", { origin: "https://evil.example", host: "plexmo.example.com" }))).toBe(false);
    });
});

describe("enforceSameOrigin", () => {
    it("returns a 403 JSON response on deny and null on allow", async () => {
        const denied = enforceSameOrigin(req("POST", { "sec-fetch-site": "cross-site" }), "/api/rules");
        expect(denied?.status).toBe(403);
        expect(await denied?.json()).toEqual({ error: "Cross-origin request blocked" });
        expect(enforceSameOrigin(req("POST", { "sec-fetch-site": "same-origin" }), "/api/rules")).toBeNull();
    });
});
