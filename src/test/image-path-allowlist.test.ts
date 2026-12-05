import { describe, it, expect } from "vitest";
import { buildPmsImageUrls, isAllowedPmsPath as isAllowed } from "@/lib/image-proxy-paths";

describe("/api/image relative path allowlist", () => {
    it("accepts the thumb shapes Plexmo actually stores", () => {
        // library_items.thumb / session.thumb, straight from PMS
        expect(isAllowed("/library/metadata/1064/thumb/1700000000")).toBe(true);
        // synthesized in src/lib/stats/media-thumbs.ts
        expect(isAllowed("/library/metadata/1064/thumb")).toBe(true);
        expect(isAllowed("/library/metadata/1064/art/1700000000")).toBe(true);
        expect(isAllowed("/library/sections/3/composite/1700000000")).toBe(true);
    });

    it("rejects privileged PMS endpoints reachable with the admin token", () => {
        expect(isAllowed("/accounts")).toBe(false);
        expect(isAllowed("/status/sessions")).toBe(false);
        expect(isAllowed("/:/prefs")).toBe(false);
        expect(isAllowed("/myplex/account")).toBe(false);
    });

    it("rejects the library listing, which a bare /library/ prefix would admit", () => {
        expect(isAllowed("/library/sections/1/all")).toBe(false);
        expect(isAllowed("/library/sections")).toBe(false);
        expect(isAllowed("/library/metadata/1064")).toBe(false);
    });

    it("rejects traversal and query smuggling", () => {
        expect(isAllowed("/library/metadata/../../accounts/thumb")).toBe(false);
        expect(isAllowed("/library/metadata/1/thumb?X-Plex-Token=x")).toBe(false);
        expect(isAllowed("/library/metadata/1/thumb#frag")).toBe(false);
        expect(isAllowed("//evil.example/library/metadata/1/thumb")).toBe(false);
    });

    it("rejects percent-encoded traversal and other escapes (confirmed %2e%2e bypass)", () => {
        expect(isAllowed("/library/metadata/%2e%2e/thumb")).toBe(false);
        expect(isAllowed("/library/metadata/1/thumb/%2e%2e")).toBe(false);
        expect(isAllowed("/library/metadata/%2E%2E%2F%2E%2E%2Faccounts/thumb")).toBe(false);
        expect(isAllowed("/library/metadata/1/thumb/a.b")).toBe(false);
        expect(isAllowed("/library/metadata/1\\x/thumb")).toBe(false);
    });

    it("re-checks the path after URL normalisation", () => {
        const urls = buildPmsImageUrls("http://pms:32400", "tok", "/library/metadata/1/thumb/2", 100, 150);
        expect(urls).not.toBeNull();
        const target = new URL(urls!.targetUrl);
        expect(target.pathname).toBe("/library/metadata/1/thumb/2");
        expect(target.searchParams.get("X-Plex-Token")).toBe("tok");
        expect(new URL(urls!.transcodeUrl!).searchParams.get("url")).toBe("/library/metadata/1/thumb/2");
        expect(buildPmsImageUrls("http://pms:32400", "tok", "/library/metadata/%2e%2e/thumb")).toBeNull();
    });
});
