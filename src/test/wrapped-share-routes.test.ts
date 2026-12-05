// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

type Caller = { id: string; username: string; email: string; scope: { role: "owner" | "viewer"; serverIds: string[] | "all" } };
const auth: { session: Caller | null; apiKey: boolean } = { session: null, apiKey: false };
vi.mock("@/lib/auth-guard", async () => {
    const { isOwnerLike } = await import("@/lib/authz");
    return {
        requireSession: async () => auth.session,
        requireOwner: async () => (auth.session && isOwnerLike(auth.session) ? auth.session : null),
        isOwnerLike,
    };
});
vi.mock("@/lib/api-auth", () => ({ validateApiKey: () => auth.apiKey }));
const served: unknown[] = [];
vi.mock("@/lib/image-proxy", async () => {
    const { NextResponse } = await import("next/server");
    return {
        serveProxiedImage: async (upstream: unknown) => {
            served.push(upstream);
            return new NextResponse(new Uint8Array([1]), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" } });
        },
    };
});

import { db } from "@/lib/db";
import { clearStatsCache } from "@/lib/stats/stats-cache";
import { setWrappedSharingEnabled } from "@/lib/stats/wrapped-settings";
import { SHARE_LOOKUPS_PER_CLIENT_PER_MINUTE, resetShareLimiters } from "@/lib/stats/wrapped-share-http";
import { GET as tasteGET } from "@/app/api/stats/wrapped/taste/route";
import { PUT as consentPUT } from "@/app/api/stats/wrapped/consent/route";
import { DELETE as resetDELETE } from "@/app/api/settings/wrapped/consent/route";
import { GET as sharesGET, POST as sharesPOST } from "@/app/api/stats/wrapped/shares/route";
import { DELETE as shareDELETE } from "@/app/api/stats/wrapped/shares/[id]/route";
import { GET as viewGET } from "@/app/api/share/view/route";
import { GET as imageGET } from "@/app/api/share/image/route";
import { TASTE_YEAR, seedPlays, seedTasteCatalog } from "@/test/wrapped-taste-fixtures";

const OWNER: Caller = { id: "owner-1", username: "o", email: "o@x", scope: { role: "owner", serverIds: "all" } };
const VIEWER: Caller = { id: "v", username: "v", email: "v@x", scope: { role: "viewer", serverIds: ["srv-a"] } };
const BASE = "http://plexmo.local";
const json = (body: unknown, method = "POST") => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const createLink = async (body: Record<string, unknown> = { year: TASTE_YEAR }) =>
    sharesPOST(new Request(`${BASE}/api/stats/wrapped/shares`, json(body)));
const tokenOf = (path: string) => path.replace("/share/", "");
const view = (t: string, ip = "1.1.1.1") =>
    viewGET(new Request(`${BASE}/api/share/view?t=${encodeURIComponent(t)}`, { headers: { "x-forwarded-for": ip } }));

beforeEach(() => {
    clearStatsCache();
    resetShareLimiters();
    served.length = 0;
    seedTasteCatalog(db);
    db.prepare("UPDATE servers SET ownerAccountId = 'owner-1' WHERE id = 'srv-a'").run();
    db.prepare("INSERT INTO allowed_users (id, email, createdAt, removeAfterLogin, serverIds) VALUES ('g', 'v@x', 'x', 0, ?)").run(JSON.stringify(["srv-a"]));
    seedPlays(db, "v", [1, 2, 3]);
    seedPlays(db, "owner-1", [1, 4]);
    setWrappedSharingEnabled(true);
    auth.session = VIEWER;
    auth.apiKey = false;
});

describe("personal-data routes reject API keys", () => {
    it.each([
        ["taste", () => tasteGET(new Request(`${BASE}/api/stats/wrapped/taste`))],
        ["consent", () => consentPUT(new Request(`${BASE}/api/stats/wrapped/consent`, json({ visibility: "named" }, "PUT")))],
        ["shares GET", () => sharesGET(new Request(`${BASE}/api/stats/wrapped/shares`))],
        ["shares POST", () => createLink()],
        ["share DELETE", () => shareDELETE(new Request(`${BASE}/x`, { method: "DELETE" }), { params: Promise.resolve({ id: "x" }) })],
    ])("%s: API key → 403, nobody → 401", async (_name, call) => {
        auth.session = null;
        auth.apiKey = true;
        expect((await call()).status).toBe(403);
        auth.apiKey = false;
        expect((await call()).status).toBe(401);
    });
});

describe("taste + consent routes", () => {
    it("returns the caller's own taste response", async () => {
        const body = await (await tasteGET(new Request(`${BASE}/api/stats/wrapped/taste?year=${TASTE_YEAR}`))).json();
        expect(body).toMatchObject({ enabled: true, available: false, reason: "pool_too_small", consent: "unset", matches: [] });
    });

    it("validates consent bodies and content type", async () => {
        const put = (init: RequestInit) => consentPUT(new Request(`${BASE}/api/stats/wrapped/consent`, init));
        expect((await put({ method: "PUT", body: JSON.stringify({ visibility: "named" }) })).status).toBe(415);
        expect((await put(json({ visibility: "public" }, "PUT"))).status).toBe(400);
        expect((await put({ method: "PUT", headers: { "content-type": "application/json" }, body: "{" })).status).toBe(400);
        const ok = await put(json({ visibility: "named" }, "PUT"));
        expect(await ok.json()).toEqual({ visibility: "named", updatedAt: expect.any(Number) });
    });

    it("owner reset is owner-only", async () => {
        const del = () => resetDELETE(new Request(`${BASE}/api/settings/wrapped/consent`, { method: "DELETE" }));
        expect((await del()).status).toBe(403);
        auth.session = OWNER;
        expect(await (await del()).json()).toEqual({ reset: 0 });
    });
});

describe("share link routes", () => {
    it("403 while sharing is disabled", async () => {
        setWrappedSharingEnabled(false);
        expect((await createLink()).status).toBe(403);
        expect((await sharesGET(new Request(`${BASE}/api/stats/wrapped/shares`))).status).toBe(403);
    });

    it("creates, lists and views a link; view strips upstream refs", async () => {
        const res = await createLink({ year: TASTE_YEAR, expiresInDays: 7 });
        expect(res.status).toBe(201);
        const created = await res.json();
        expect(created).toEqual({ id: expect.any(String), path: expect.stringMatching(/^\/share\/[A-Za-z0-9_-]{43}$/), expiresAt: expect.any(Number) });
        const list = await (await sharesGET(new Request(`${BASE}/api/stats/wrapped/shares`))).json();
        expect(list).toEqual([expect.objectContaining({ id: created.id, status: "active", viewCount: 0 })]);

        const viewed = await view(tokenOf(created.path));
        expect(viewed.status).toBe(200);
        const body = await viewed.json();
        expect(body.imageCount).toBeGreaterThan(0);
        expect(body.payload.images).toBeUndefined();
        expect(JSON.stringify(body)).not.toMatch(/srv-a|serverId|\/library\//);
    });

    it("rejects invalid bodies", async () => {
        expect((await createLink({ year: TASTE_YEAR, expiresInDays: 14 })).status).toBe(400);
        expect((await createLink({ year: "2026" })).status).toBe(400);
        expect((await createLink({ year: 1999 })).status).toBe(400);
        expect((await createLink({ year: TASTE_YEAR, server: "srv-b" })).status).toBe(201); // combined ignores server
    });

    it("caps active links at 5 and creates at 10/hour", async () => {
        const capped: number[] = [];
        for (let i = 0; i < 6; i++) capped.push((await createLink()).status);
        expect(capped).toEqual([201, 201, 201, 201, 201, 429]);
        db.prepare("UPDATE wrapped_share_links SET revokedAt = 1").run(); // free the active slots
        const hourly: number[] = [];
        for (let i = 0; i < 5; i++) hourly.push((await createLink()).status);
        expect(hourly).toEqual([201, 201, 201, 201, 429]); // 11th attempt this hour
    });

    it("a viewer cannot revoke someone else's link; the owner can", async () => {
        auth.session = OWNER;
        const ownerLink = await (await createLink()).json();
        auth.session = VIEWER;
        const del = (id: string) => shareDELETE(new Request(`${BASE}/x`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
        expect((await del(ownerLink.id)).status).toBe(404);
        expect((await del("nope")).status).toBe(404);
        const mine = await (await createLink()).json();
        auth.session = OWNER;
        expect((await del(mine.id)).status).toBe(204);
        expect((await view(tokenOf(mine.path))).status).toBe(404);
    });

    it("public view: identical 404 for every failure, privacy headers on all answers", async () => {
        const created = await (await createLink()).json();
        const token = tokenOf(created.path);
        const failures = [await view("bad"), await view("A".repeat(43))];
        setWrappedSharingEnabled(false);
        failures.push(await view(token));
        setWrappedSharingEnabled(true);
        db.prepare("DELETE FROM allowed_users").run(); // creator lost access
        failures.push(await view(token));
        const bodies = await Promise.all(failures.map((r) => r.text()));
        expect(new Set(failures.map((r) => r.status))).toEqual(new Set([404]));
        expect(new Set(bodies).size).toBe(1);
        for (const res of failures) {
            expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
            expect(res.headers.get("referrer-policy")).toBe("no-referrer");
            expect(res.headers.get("cache-control")).toBe("private, no-store");
        }
    });

    it("public image serves only payload.images[i] with share headers", async () => {
        const created = await (await createLink()).json();
        const token = tokenOf(created.path);
        const img = (i: string) => imageGET(new Request(`${BASE}/api/share/image?t=${token}&i=${i}&w=300`));
        const ok = await img("0");
        expect(ok.status).toBe(200);
        expect(ok.headers.get("cache-control")).toBe("private, no-store");
        expect(ok.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
        expect(served).toEqual([{ kind: "pms", serverId: "srv-a", path: expect.stringMatching(/^\/library\/metadata\/rk\d\/thumb\/1$/) }]);
        for (const bad of ["99", "-1", "x", "", "0x1"]) expect((await img(bad)).status).toBe(404);
        const views = db.prepare("SELECT viewCount FROM wrapped_share_links").get() as { viewCount: number };
        expect(views.viewCount).toBe(0);
    });

    it("rate limits public lookups per client (30/min)", async () => {
        const statuses: number[] = [];
        for (let i = 0; i <= SHARE_LOOKUPS_PER_CLIENT_PER_MINUTE; i++) statuses.push((await view("bad", "9.9.9.9")).status);
        expect(statuses.slice(0, SHARE_LOOKUPS_PER_CLIENT_PER_MINUTE).every((s) => s === 404)).toBe(true);
        const limited = await view("bad", "9.9.9.9");
        expect(limited.status).toBe(429);
        expect(limited.headers.get("cache-control")).toBe("private, no-store");
        expect((await view("bad", "8.8.8.8")).status).toBe(404);
    });
});
