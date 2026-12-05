// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

type Caller = { id: string; scope: { role: string; serverIds: string[] | "all" } } | null;
const auth: { caller: Caller } = { caller: null };
vi.mock("@/lib/auth-guard", () => ({ authorizeApiKeyOrSession: async () => auth.caller }));

import { db } from "@/lib/db";
import { GET } from "@/app/api/stats/wrapped/route";
import { clearStatsCache } from "@/lib/stats/stats-cache";
import { setWrappedScopeMode, setWrappedSharingEnabled } from "@/lib/stats/wrapped-settings";

const get = (query: string) => GET(new Request(`http://localhost/api/stats/wrapped?${query}`));

const play = (id: string, serverId: string, seconds: number) => {
    const start = new Date(2026, 2, 1, 20).getTime();
    db.prepare(
        `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration, play_duration, percent_complete)
         VALUES (?, ?, 'u1', 'u1', 'T', '1', ?, ?, ?, ?, 95)`
    ).run(id, serverId, start, start + seconds * 1000, seconds, seconds);
};

beforeEach(() => {
    clearStatsCache();
    for (const t of ["servers", "activity_history", "settings"]) db.prepare(`DELETE FROM ${t}`).run();
    for (const [id, name] of [["srv-a", "Alpha"], ["srv-b", "Beta"]]) {
        db.prepare("INSERT INTO servers (id, name, baseUrl, token, createdAt, updatedAt) VALUES (?, ?, 'http://x', 't', 'x', 'x')").run(id, name);
    }
    play("p1", "srv-a", 3600);
    play("p2", "srv-b", 7200);
    auth.caller = { id: "u1", scope: { role: "viewer", serverIds: ["srv-a"] } };
});

describe("GET /api/stats/wrapped", () => {
    it("401s without a caller", async () => {
        auth.caller = null;
        expect((await get("year=2026")).status).toBe(401);
    });

    it("returns scope, serverSummary and features in combined mode", async () => {
        const body = await (await get("year=2026&server=srv-b")).json();
        expect(body.scope).toEqual({ mode: "combined", serverId: null, servers: [{ id: "srv-a", name: "Alpha" }] });
        expect(body.wrapped.totals.seconds).toBe(3600); // srv-b ignored and out of scope
        expect(body.serverSummary).toMatchObject({ seconds: 3600, activeUsers: 1, userSharePct: 100 });
        expect(body.features).toEqual({ tasteMatch: true, sharing: false });
    });

    it("403s a per_server request outside the caller's scope", async () => {
        setWrappedScopeMode("per_server");
        expect((await get("year=2026&server=srv-b")).status).toBe(403);
        const ok = await (await get("year=2026&server=srv-a")).json();
        expect(ok.scope).toMatchObject({ mode: "per_server", serverId: "srv-a" });
    });

    it("defaults per_server to the most-watched server for an owner", async () => {
        setWrappedScopeMode("per_server");
        auth.caller = { id: "u1", scope: { role: "owner", serverIds: "all" } };
        const body = await (await get("year=2026")).json();
        expect(body.scope.serverId).toBe("srv-b");
        expect(body.wrapped.totals.seconds).toBe(7200);
    });

    it("never offers taste or sharing to API keys", async () => {
        setWrappedSharingEnabled(true);
        auth.caller = { id: "apikey", scope: { role: "api", serverIds: "all" } };
        const body = await (await get("year=2026&user=u1")).json();
        expect(body.features).toEqual({ tasteMatch: false, sharing: false });
    });
});
