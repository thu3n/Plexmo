// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { getWrapped, type WrappedData } from "@/lib/stats/wrapped";
import { buildSharePayload, toPublicSharePayload } from "@/lib/stats/wrapped-share-payload";
import { TASTE_YEAR, seedIdentity, seedPlays, seedTasteCatalog } from "@/test/wrapped-taste-fixtures";

/** Keys that must never appear anywhere in a public share payload. */
const FORBIDDEN_KEYS = [
    "serverId", "serverIds", "serverName", "servers", "server", "serverSummary", "rank", "ratingKey", "mediaId",
    "showMediaId", "userId", "accountId", "email", "ip", "ipAddress", "address", "device", "devices", "player",
    "platform", "taste", "tasteMatch", "matches", "people", "thumb", "path", "url", "images", "token", "evidence",
];

const allKeys = (value: unknown, out: string[] = []): string[] => {
    if (Array.isArray(value)) value.forEach((v) => allKeys(v, out));
    else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
            out.push(key);
            allKeys(child, out);
        }
    }
    return out;
};

const allStrings = (value: unknown, out: string[] = []): string[] => {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) value.forEach((v) => allStrings(v, out));
    else if (value && typeof value === "object") Object.values(value).forEach((v) => allStrings(v, out));
    return out;
};

/** A Rewind stuffed with every sensitive field the sanitizer must drop. */
const hostile = (): WrappedData => {
    seedTasteCatalog(db);
    seedPlays(db, "v", [1, 2, 3, 4], { count: 12 });
    seedPlays(db, "other", [1], { count: 12 });
    seedIdentity(db, "v", "Viv", { email: "viv@example.com" });
    const real = getWrapped({ userId: "v", year: TASTE_YEAR });
    return {
        ...real,
        devices: [{ name: "Living Room TV", plays: 3, seconds: 9 }],
        rank: { position: 1, of: 2 } as unknown as WrappedData["rank"],
        cast: { directors: [{ name: "Dir", titles: 1, seconds: 1, thumb: "https://plex.tv/x" }], actors: [] },
        ...({ serverSummary: { seconds: 1 }, taste: { matches: [] }, ipAddress: "10.0.0.1" } as object),
    };
};

describe("buildSharePayload", () => {
    const wrapped = hostile();
    const payload = buildSharePayload(wrapped);
    const visible = toPublicSharePayload(payload);

    it("deep scan: no forbidden key anywhere in the public payload", () => {
        const keys = allKeys(visible);
        for (const key of FORBIDDEN_KEYS) expect(keys).not.toContain(key);
    });

    it("deep scan: the full payload only carries upstream refs under `images`", () => {
        const { images, ...rest } = payload;
        expect(allKeys(rest).filter((k) => FORBIDDEN_KEYS.includes(k))).toEqual([]);
        for (const image of images) expect(Object.keys(image).sort()).toEqual(["path", "serverId"]);
    });

    it("leaks no sensitive values (server, device, email, IP, other users)", () => {
        const text = JSON.stringify(visible);
        for (const needle of ["srv-a", "srv-b", "Alpha", "Beta", "Living Room", "viv@example.com", "10.0.0.1", "other", "/library/"]) {
            expect(text).not.toContain(needle);
        }
        expect(allStrings(visible)).not.toContain("v");
    });

    it("keeps the allowlisted summary with posters referenced by index", () => {
        expect(visible).toMatchObject({ version: 1, userName: "Viv", year: TASTE_YEAR, topGenre: expect.any(String) });
        expect(visible.topMovies.length).toBeLessThanOrEqual(3);
        expect(visible.topMovies[0]).toEqual({ title: expect.stringMatching(/^Movie /), year: 2020, image: 0 });
        expect(visible.cast).toEqual({ directors: ["Dir"], actors: [] });
        for (const t of visible.topMovies) {
            if (t.image !== null) expect(payload.images[t.image].path).toMatch(/^\/library\/metadata\//);
        }
    });

    it("drops image refs that are not allowlisted PMS image paths", () => {
        const evil = buildSharePayload({
            ...wrapped,
            topMovies: [{ mediaId: 1, title: "X", year: null, plays: 1, seconds: 1, thumb: { serverId: "srv-a", path: "/accounts" } }],
            topShows: [],
            longestBinge: null,
        });
        expect(evil.images).toEqual([]);
        expect(evil.topMovies[0].image).toBeNull();
    });
});
