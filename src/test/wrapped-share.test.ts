// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { setWrappedSharingEnabled } from "@/lib/stats/wrapped-settings";
import {
    MAX_ACTIVE_SHARES, createShare, listShares, resolveShareToken, revokeShare, type CreateShareInput, type SharePayload,
} from "@/lib/stats/wrapped-share";
import { SHARE_TOKEN_PATTERN, hashShareToken } from "@/lib/stats/wrapped-share-token";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 5).getTime();
const PAYLOAD: SharePayload = {
    version: 1, userName: "Viv", year: 2026, totals: { plays: 1, seconds: 1, activeDays: 1, titles: 1 },
    topShows: [], topMovies: [], topGenre: null, personality: null, longestStreakDays: null, binge: null, cast: null,
    images: [{ serverId: "srv-a", path: "/library/metadata/1/thumb/1" }],
};

const create = (over: Partial<CreateShareInput> = {}) => {
    const result = createShare({
        accountId: "owner-1", year: 2026, serverIds: undefined, creator: { role: "owner", email: null },
        payload: PAYLOAD, expiresInDays: 30, now: NOW, ...over,
    });
    if (!result.ok) throw new Error("limit");
    return result;
};

beforeEach(() => {
    for (const t of ["wrapped_share_links", "settings", "servers", "allowed_users"]) db.prepare(`DELETE FROM ${t}`).run();
    db.prepare("INSERT INTO servers (id, name, baseUrl, token, ownerAccountId, createdAt, updatedAt) VALUES ('srv-a', 'A', 'http://x', 't', 'owner-1', 'x', 'x')").run();
    db.prepare("INSERT INTO servers (id, name, baseUrl, token, createdAt, updatedAt) VALUES ('srv-b', 'B', 'http://x', 't', 'x', 'x')").run();
    setWrappedSharingEnabled(true);
});

const grant = (email: string, serverIds: string[] | null, expiresAt: string | null = null) =>
    db.prepare("INSERT INTO allowed_users (id, email, createdAt, removeAfterLogin, expiresAt, serverIds) VALUES (?, ?, 'x', 0, ?, ?)")
        .run(email, email, expiresAt, serverIds ? JSON.stringify(serverIds) : null);

describe("share links", () => {
    it("returns a 43-char base64url token once and stores only its sha256", () => {
        const { rawToken, id, expiresAt } = create();
        expect(rawToken).toMatch(SHARE_TOKEN_PATTERN);
        expect(expiresAt).toBe(NOW + 30 * DAY);
        const row = db.prepare("SELECT * FROM wrapped_share_links WHERE id = ?").get(id) as Record<string, unknown>;
        expect(row.tokenHash).toBe(hashShareToken(rawToken));
        expect(JSON.stringify(row)).not.toContain(rawToken);
    });

    it("resolves a valid token and counts the view (images do not)", () => {
        const { rawToken, id } = create();
        expect(resolveShareToken(rawToken, { now: NOW + DAY })?.payload).toEqual(PAYLOAD);
        resolveShareToken(rawToken, { now: NOW + DAY, countView: false });
        const row = db.prepare("SELECT viewCount, lastViewedAt FROM wrapped_share_links WHERE id = ?").get(id);
        expect(row).toEqual({ viewCount: 1, lastViewedAt: NOW + DAY });
    });

    it("rejects malformed, unknown, expired and revoked tokens", () => {
        const { rawToken, id } = create({ expiresInDays: 7 });
        expect(resolveShareToken("short", { now: NOW })).toBeNull();
        expect(resolveShareToken(`${rawToken.slice(0, 42)}!`, { now: NOW })).toBeNull();
        expect(resolveShareToken("A".repeat(43), { now: NOW })).toBeNull();
        expect(resolveShareToken(null, { now: NOW })).toBeNull();
        expect(resolveShareToken(rawToken, { now: NOW + 7 * DAY })).toBeNull();
        expect(revokeShare(id, { accountId: "owner-1", ownerLike: false }, NOW)).toBe(true);
        expect(resolveShareToken(rawToken, { now: NOW + DAY })).toBeNull();
    });

    it("the owner's kill switch disables every link", () => {
        const { rawToken } = create();
        setWrappedSharingEnabled(false);
        expect(resolveShareToken(rawToken, { now: NOW })).toBeNull();
        setWrappedSharingEnabled(true);
        expect(resolveShareToken(rawToken, { now: NOW })).not.toBeNull();
    });

    it("dies when the creator is no longer the owner", () => {
        const { rawToken } = create();
        db.prepare("UPDATE servers SET ownerAccountId = 'someone-else'").run();
        expect(resolveShareToken(rawToken, { now: NOW })).toBeNull();
    });

    it("viewer links need a live grant that still covers the snapshot's servers", () => {
        grant("v@x", ["srv-a"]);
        const viewer = { accountId: "v1", creator: { role: "viewer" as const, email: "v@x" } };
        const scoped = create({ ...viewer, serverIds: ["srv-a"] });
        const unrestricted = create({ ...viewer, serverIds: undefined });
        expect(resolveShareToken(scoped.rawToken, { now: NOW })).not.toBeNull();
        expect(resolveShareToken(unrestricted.rawToken, { now: NOW })).toBeNull();

        db.prepare("UPDATE allowed_users SET serverIds = ? WHERE email = 'v@x'").run(JSON.stringify(["srv-b"]));
        expect(resolveShareToken(scoped.rawToken, { now: NOW })).toBeNull();

        db.prepare("DELETE FROM allowed_users").run();
        grant("v@x", null, new Date(NOW - DAY).toISOString()); // expired grant
        expect(resolveShareToken(scoped.rawToken, { now: NOW })).toBeNull();
    });

    it("caps active links per user at 5 (expired/revoked do not count)", () => {
        const first = create({ expiresInDays: 7 });
        for (let i = 1; i < MAX_ACTIVE_SHARES; i++) create();
        expect(createShare({ accountId: "owner-1", year: 2026, serverIds: undefined, creator: { role: "owner", email: null }, payload: PAYLOAD, expiresInDays: 30, now: NOW }))
            .toEqual({ ok: false, reason: "limit" });
        expect(() => create({ now: NOW + 8 * DAY })).not.toThrow(); // first one expired
        revokeShare(first.id, { accountId: "owner-1", ownerLike: false }, NOW);
        expect(() => create({ accountId: "other" })).not.toThrow();
    });

    it("lists own links with status; only the creator or owner-like may revoke", () => {
        const mine = create({ accountId: "v1" });
        create({ accountId: "v2" });
        expect(revokeShare(mine.id, { accountId: "v2", ownerLike: false }, NOW)).toBe(false);
        expect(revokeShare("missing", { accountId: "v1", ownerLike: false }, NOW)).toBe(false);
        expect(listShares("v1", NOW)[0]).toMatchObject({ id: mine.id, status: "active", viewCount: 0, revokedAt: null });
        expect(revokeShare(mine.id, { accountId: "owner-1", ownerLike: true }, NOW)).toBe(true);
        expect(listShares("v1", NOW)[0]).toMatchObject({ status: "revoked", revokedAt: NOW });
        expect(listShares("v2", NOW + 31 * DAY)[0].status).toBe("expired");
        expect(Object.keys(listShares("v1", NOW)[0]).sort()).toEqual(
            ["createdAt", "expiresAt", "id", "revokedAt", "status", "viewCount", "year"],
        );
    });
});
