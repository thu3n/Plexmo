import { describe, expect, it, vi } from "vitest";
import type { DbServer } from "@/lib/servers";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

const sockets: { close: ReturnType<typeof vi.fn> }[] = [];
vi.mock("ws", () => ({
    default: class FakeSocket {
        close = vi.fn();
        constructor() {
            sockets.push(this);
        }
        on() {
            return this;
        }
        removeAllListeners() {
            return this;
        }
    },
}));

const SERVER = { id: "srv-ws", name: "Plex", baseUrl: "http://plex:32400", token: "t" } as DbServer;

describe("plex listener registry", () => {
    it("lets a separately loaded module copy (route bundle) see and close the instrumentation's socket", async () => {
        const instrumentation = await import("@/lib/plex-listener");
        instrumentation.connectToServer(SERVER);
        expect(sockets).toHaveLength(1);

        vi.resetModules();
        const route = await import("@/lib/plex-listener");
        expect(route).not.toBe(instrumentation);

        route.connectToServer(SERVER); // e.g. server update kick
        expect(sockets).toHaveLength(1); // no duplicate listener

        route.disconnectFromServer(SERVER.id); // server deleted
        expect(sockets[0].close).toHaveBeenCalledTimes(1);
    });
});
