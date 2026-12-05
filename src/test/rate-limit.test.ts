// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createFixedWindowLimiter } from "@/lib/rate-limit";
import { DIRECT_CLIENT_KEY, clientKeyFromRequest, parseTrustProxyHops } from "@/lib/client-key";

const WINDOW = 60_000;

describe("createFixedWindowLimiter", () => {
    it("limits per key and resets after the window", () => {
        const limiter = createFixedWindowLimiter({ windowMs: WINDOW, maxPerKey: 2 });
        expect(limiter.allow("a", 0)).toBe(true);
        expect(limiter.allow("a", 1)).toBe(true);
        expect(limiter.allow("a", 2)).toBe(false);
        expect(limiter.allow("b", 3)).toBe(true);
        expect(limiter.allow("a", WINDOW + 1)).toBe(true);
    });

    it("enforces the global cap across keys", () => {
        const limiter = createFixedWindowLimiter({ windowMs: WINDOW, maxPerKey: 10, maxGlobal: 3 });
        expect(limiter.allow("a", 0)).toBe(true);
        expect(limiter.allow("b", 0)).toBe(true);
        expect(limiter.allow("c", 0)).toBe(true);
        expect(limiter.allow("d", 0)).toBe(false);
        expect(limiter.allow("d", WINDOW)).toBe(true);
    });

    it("stays bounded and fails open per key when the table is full", () => {
        const limiter = createFixedWindowLimiter({ windowMs: WINDOW, maxPerKey: 1, maxTrackedKeys: 2 });
        limiter.allow("a", 0);
        limiter.allow("b", 0);
        expect(limiter.allow("c", 0)).toBe(true);
        expect(limiter.allow("c", 0)).toBe(true);
        expect(limiter.allow("a", 0)).toBe(false);
    });

    it("reset clears all windows", () => {
        const limiter = createFixedWindowLimiter({ windowMs: WINDOW, maxPerKey: 1, maxGlobal: 1 });
        limiter.allow("a", 0);
        limiter.reset();
        expect(limiter.allow("a", 0)).toBe(true);
    });
});

const req = (headers: Record<string, string>) => ({ headers: new Headers(headers) });

describe("clientKeyFromRequest", () => {
    it("uses the right-most XFF entry by default (one trusted proxy)", () => {
        expect(clientKeyFromRequest(req({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }), {})).toBe("1.2.3.4");
    });

    it("ignores a spoofed left-most entry", () => {
        const spoofed = req({ "x-forwarded-for": "1.1.1.1, 9.9.9.9" });
        const other = req({ "x-forwarded-for": "2.2.2.2, 9.9.9.9" });
        expect(clientKeyFromRequest(spoofed, {})).toBe(clientKeyFromRequest(other, {}));
    });

    it("honours TRUST_PROXY_HOPS", () => {
        const r = req({ "x-forwarded-for": "6.6.6.6, 1.2.3.4, 10.0.0.2" });
        expect(clientKeyFromRequest(r, { TRUST_PROXY_HOPS: "2" })).toBe("1.2.3.4");
        expect(clientKeyFromRequest(r, { TRUST_PROXY_HOPS: "5" })).toBe("6.6.6.6");
        expect(clientKeyFromRequest(r, { TRUST_PROXY_HOPS: "0" })).toBe(DIRECT_CLIENT_KEY);
    });

    it("shares one direct bucket without XFF", () => {
        expect(clientKeyFromRequest(req({}), {})).toBe(DIRECT_CLIENT_KEY);
        expect(clientKeyFromRequest(req({ "x-forwarded-for": " , " }), {})).toBe(DIRECT_CLIENT_KEY);
    });

    it("trusts CF-Connecting-IP only when enabled", () => {
        const r = req({ "cf-connecting-ip": "8.8.8.8", "x-forwarded-for": "1.2.3.4" });
        expect(clientKeyFromRequest(r, {})).toBe("1.2.3.4");
        expect(clientKeyFromRequest(r, { TRUST_CF_CONNECTING_IP: "true" })).toBe("8.8.8.8");
    });

    it("parses TRUST_PROXY_HOPS defensively", () => {
        expect(parseTrustProxyHops(undefined)).toBe(1);
        expect(parseTrustProxyHops("3")).toBe(3);
        expect(parseTrustProxyHops("-1")).toBe(1);
        expect(parseTrustProxyHops("abc")).toBe(1);
    });
});
