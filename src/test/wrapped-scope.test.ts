import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { NO_SERVER_ID, type AccessScope } from "@/lib/authz";
import { resolveWrappedScope, type WrappedScopeRequest } from "@/lib/stats/wrapped-scope";

const owner: AccessScope = { role: "owner", serverIds: "all" };
const viewerA: AccessScope = { role: "viewer", serverIds: ["srv-a"] };
const viewerAll: AccessScope = { role: "viewer", serverIds: "all" };
const revoked: AccessScope = { role: "viewer", serverIds: [] };

const server = (id: string, name: string, archived = false) =>
    db.prepare(
        `INSERT INTO servers (id, name, baseUrl, token, createdAt, updatedAt, archivedAt)
         VALUES (?, ?, 'http://x', 't', '2026-01-01', '2026-01-01', ?)`
    ).run(id, name, archived ? "2026-02-01" : null);

let seq = 0;
const play = (serverId: string, start: number, seconds: number) =>
    db.prepare(
        `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration, play_duration)
         VALUES (?, ?, 'u1', 'u1', 'T', '1', ?, ?, ?, ?)`
    ).run(`sc-${seq++}`, serverId, start, start + seconds * 1000, seconds, seconds);

const req = (over: Partial<WrappedScopeRequest>): WrappedScopeRequest => ({
    access: owner, mode: "combined", requestedServer: null, userId: "u1", year: 2026, ...over,
});

beforeEach(() => {
    db.prepare("DELETE FROM servers").run();
    db.prepare("DELETE FROM activity_history").run();
    server("srv-a", "Alpha");
    server("srv-b", "Beta");
    server("srv-old", "Old", true);
    play("srv-a", new Date(2026, 1, 1).getTime(), 600);
    play("srv-b", new Date(2026, 2, 1).getTime(), 9000);
    play("srv-a", new Date(2025, 2, 1).getTime(), 90_000); // other year
});

describe("resolveWrappedScope — combined", () => {
    it("ignores the server param and covers the whole access scope", () => {
        const r = resolveWrappedScope(req({ requestedServer: "srv-b" }));
        expect(r).toMatchObject({ ok: true, serverIds: undefined, scope: { mode: "combined", serverId: null } });
        if (r.ok) expect(r.scope.servers).toEqual([{ id: "srv-a", name: "Alpha" }, { id: "srv-b", name: "Beta" }]);
    });

    it("keeps a scoped viewer inside their servers, even when naming another", () => {
        const r = resolveWrappedScope(req({ access: viewerA, requestedServer: "srv-b" }));
        expect(r).toMatchObject({ ok: true, serverIds: ["srv-a"] });
        if (r.ok) expect(r.scope.servers.map((s) => s.id)).toEqual(["srv-a"]);
    });

    it("keeps a revoked viewer on the match-nothing scope", () => {
        const r = resolveWrappedScope(req({ access: revoked }));
        expect(r).toMatchObject({ ok: true, serverIds: [NO_SERVER_ID] });
    });
});

describe("resolveWrappedScope — per_server", () => {
    it("defaults to the user's most-watched server that year", () => {
        expect(resolveWrappedScope(req({ mode: "per_server" }))).toMatchObject({
            ok: true, serverIds: ["srv-b"], scope: { mode: "per_server", serverId: "srv-b" },
        });
        // In 2025 only srv-a had plays.
        expect(resolveWrappedScope(req({ mode: "per_server", year: 2025 }))).toMatchObject({ serverIds: ["srv-a"] });
    });

    it("falls back to the first listed server without plays", () => {
        expect(resolveWrappedScope(req({ mode: "per_server", userId: "nobody" }))).toMatchObject({ serverIds: ["srv-a"] });
    });

    it("honours a requested server inside the scope", () => {
        expect(resolveWrappedScope(req({ mode: "per_server", requestedServer: "srv-a" }))).toMatchObject({
            ok: true, serverIds: ["srv-a"],
        });
        expect(resolveWrappedScope(req({ mode: "per_server", access: viewerAll, requestedServer: "srv-b" }))).toMatchObject({
            ok: true, serverIds: ["srv-b"],
        });
    });

    it("refuses servers outside the scope, unknown and archived ones alike with 403", () => {
        for (const requestedServer of ["srv-b", "srv-nope", "srv-old"]) {
            expect(resolveWrappedScope(req({ mode: "per_server", access: viewerA, requestedServer }))).toEqual({
                ok: false, status: 403, error: expect.any(String),
            });
        }
        expect(resolveWrappedScope(req({ mode: "per_server", requestedServer: "srv-nope" }))).toMatchObject({ ok: false, status: 403 });
    });

    it("never widens a scoped viewer when defaulting", () => {
        expect(resolveWrappedScope(req({ mode: "per_server", access: viewerA }))).toMatchObject({ serverIds: ["srv-a"] });
        expect(resolveWrappedScope(req({ mode: "per_server", access: revoked }))).toMatchObject({ serverIds: [NO_SERVER_ID] });
    });

    it("rejects an oversized server id with 400", () => {
        expect(resolveWrappedScope(req({ mode: "per_server", requestedServer: "x".repeat(129) }))).toMatchObject({ ok: false, status: 400 });
    });
});

describe("cache keys", () => {
    it("differ by effective scope and by mode", () => {
        const keys = [
            resolveWrappedScope(req({})),
            resolveWrappedScope(req({ access: viewerA })),
            resolveWrappedScope(req({ mode: "per_server", requestedServer: "srv-a" })),
            resolveWrappedScope(req({ mode: "per_server", requestedServer: "srv-b" })),
        ].map((r) => (r.ok ? r.cacheKey : "error"));
        expect(new Set(keys).size).toBe(4);
        // Same effective servers, different mode: still distinct.
        expect(keys[1]).not.toBe(keys[2]);
    });
});
