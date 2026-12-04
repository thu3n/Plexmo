#!/usr/bin/env node
// Applies the URL_BASE env var to a Docker image's prebuilt Next.js output.
//
// Next.js bakes basePath in at build time, so images are built with the
// placeholder basePath "/__PLEXMO_BASE__". This script runs from
// docker-entrypoint.sh on every container start:
//   --snapshot  (image build) copies every file containing the placeholder
//               into SNAPSHOT_DIR, untouched.
//   (default)   (container start) rewrites each live file from its pristine
//               snapshot, so changing URL_BASE between restarts works.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PLACEHOLDER = "/__PLEXMO_BASE__";
const SEGMENTS = /^(\/[A-Za-z0-9._-]+)+$/;
// Matches the placeholder with any run of escaping backslashes before it, as
// it appears in plain strings ("/__PLEXMO_BASE__/x") and in serialized route
// regexes ("^\\/__PLEXMO_BASE__(?:\\/...").
const OCCURRENCE = /(\\*)\/__PLEXMO_BASE__/g;

/** "plexmo/" → "/plexmo"; "" or "/" → "". Throws on unsafe values. Mirrors src/lib/url-base.ts. */
export function normalizeUrlBase(raw) {
    const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
    if (trimmed === "") return "";
    const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    if (!SEGMENTS.test(withSlash)) {
        throw new Error(`Invalid URL_BASE "${raw}": use a path like /plexmo (letters, digits, . _ - and /).`);
    }
    return withSlash;
}

/** Replace every placeholder occurrence, re-escaping the base's slashes the same way. */
export function rewriteContent(content, base) {
    return content.replace(OCCURRENCE, (_, escapes) => base.split("/").join(`${escapes}/`));
}

function* walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name !== "node_modules" && entry.name !== "cache") yield* walk(full);
        } else if (entry.isFile()) {
            yield full;
        }
    }
}

function snapshot(appDir, snapshotDir) {
    const roots = [path.join(appDir, ".next"), path.join(appDir, "public"), path.join(appDir, "server.js")];
    let count = 0;
    for (const root of roots) {
        const files = fs.existsSync(root) && fs.statSync(root).isFile() ? [root] : walk(root);
        for (const file of files) {
            const buf = fs.readFileSync(file);
            if (!buf.includes(PLACEHOLDER)) continue;
            const target = path.join(snapshotDir, path.relative(appDir, file));
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, buf);
            count++;
        }
    }
    console.log(`[URL_BASE] Snapshotted ${count} file(s) containing the base path placeholder.`);
}

function apply(appDir, snapshotDir, base) {
    let count = 0;
    for (const pristine of walk(snapshotDir)) {
        const live = path.join(appDir, path.relative(snapshotDir, pristine));
        fs.writeFileSync(live, rewriteContent(fs.readFileSync(pristine, "utf8"), base));
        count++;
    }
    console.log(`[URL_BASE] Serving at ${base || "/"} (${count} file(s) rewritten).`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    const appDir = process.env.APP_DIR || "/app";
    const snapshotDir = process.env.URL_BASE_SNAPSHOT_DIR || path.join(appDir, ".url-base-snapshot");
    if (process.argv.includes("--snapshot")) {
        snapshot(appDir, snapshotDir);
    } else {
        try {
            apply(appDir, snapshotDir, normalizeUrlBase(process.env.URL_BASE));
        } catch (e) {
            console.error(`[URL_BASE] ${e instanceof Error ? e.message : e}`);
            process.exit(1);
        }
    }
}
