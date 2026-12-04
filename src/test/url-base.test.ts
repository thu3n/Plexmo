// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeUrlBase } from "@/lib/url-base";
import { normalizeUrlBase as normalizeAtStart, rewriteContent } from "../../scripts/apply-url-base.mjs";

describe("normalizeUrlBase", () => {
    const cases: [string | undefined, string][] = [
        [undefined, ""],
        ["", ""],
        ["/", ""],
        ["plexmo", "/plexmo"],
        ["/plexmo/", "/plexmo"],
        [" /apps/plexmo ", "/apps/plexmo"],
    ];

    it.each(cases)("%j -> %j (build and container start agree)", (raw, expected) => {
        expect(normalizeUrlBase(raw)).toBe(expected);
        expect(normalizeAtStart(raw)).toBe(expected);
    });

    it.each(["/plex mo", "/a//b", "/x?y", "/$(id)", '/"x'])("refuses %j", (raw) => {
        expect(() => normalizeUrlBase(raw)).toThrow(/Invalid URL_BASE/);
        expect(() => normalizeAtStart(raw)).toThrow(/Invalid URL_BASE/);
    });
});

describe("rewriteContent", () => {
    const sample = [
        'href="/__PLEXMO_BASE__/_next/static/a.js"',
        'basePath:"/__PLEXMO_BASE__"',
        String.raw`{"regexp":"^\\/__PLEXMO_BASE__(?:\\/(_next))?$"}`,
    ].join("\n");

    it("applies a base, re-escaping slashes inside serialized regexes", () => {
        expect(rewriteContent(sample, "/apps/plexmo")).toBe([
            'href="/apps/plexmo/_next/static/a.js"',
            'basePath:"/apps/plexmo"',
            String.raw`{"regexp":"^\\/apps\\/plexmo(?:\\/(_next))?$"}`,
        ].join("\n"));
    });

    it("removes the placeholder entirely at the domain root, escapes included", () => {
        expect(rewriteContent(sample, "")).toBe([
            'href="/_next/static/a.js"',
            'basePath:""',
            String.raw`{"regexp":"^(?:\\/(_next))?$"}`,
        ].join("\n"));
    });
});

// Tripwire: next/link and the router add the URL Base themselves, but raw URLs
// (fetch, <img src>, SWR keys, window.location) do not. A bare "/api/..." or
// "/images/..." literal in client code works at the domain root and silently
// 404s behind a sub-path proxy.
describe("raw app URLs go through withBase()", () => {
    const SRC = path.resolve(__dirname, "..");
    // Files that compare request paths (already base-stripped) or address
    // external servers rather than building browser URLs.
    const EXEMPT = [
        /^app[\\/]api[\\/]/,
        /^test[\\/]/,
        /\.test\.tsx?$/,
        /^middleware\.ts$/,
        /^lib[\\/](middleware-paths|wizard-allowlist|tautulli-url|base-path)\.ts$/,
        /^lib[\\/]plex[\\/]/,
        /^lib[\\/]sw[\\/]/,
        /^app[\\/]sw\.ts$/,
        /^app[\\/]library[\\/]/,
    ];
    const RAW_URL = /(?<!withBase\()(["'`])\/(api|images|icons|splash)\//;

    const files = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
            const full = path.join(dir, name);
            return statSync(full).isDirectory() ? files(full) : /\.tsx?$/.test(name) ? [full] : [];
        });

    it("has no un-prefixed app URL literals", () => {
        const offenders = files(SRC)
            .map((f) => path.relative(SRC, f))
            .filter((rel) => !EXEMPT.some((r) => r.test(rel)))
            .flatMap((rel) =>
                readFileSync(path.join(SRC, rel), "utf-8")
                    .split("\n")
                    .map((line, i) => ({ line, at: `${rel}:${i + 1}` }))
                    .filter(({ line }) => RAW_URL.test(line) && !/^\s*(\/\/|\*)/.test(line))
                    .map(({ at, line }) => `${at}  ${line.trim()}`)
            );
        expect(offenders).toEqual([]);
    });
});
