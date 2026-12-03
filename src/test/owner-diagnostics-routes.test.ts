// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

const guard = { owner: false };
vi.mock("@/lib/auth-guard", () => ({
    requireOwner: async () => (guard.owner ? { role: "owner" } : null),
}));

import { GET as getLogs } from "@/app/api/settings/logs/route";
import { GET as getSystem } from "@/app/api/settings/system/route";
import { clearLogBuffer, recordLog } from "@/lib/log-buffer";

const request = (path: string) => new Request(`http://localhost${path}`);

beforeEach(() => {
    guard.owner = false;
    clearLogBuffer();
});

describe("owner-only diagnostics routes", () => {
    it("refuse anyone but the owner", async () => {
        expect((await getLogs(request("/api/settings/logs"))).status).toBe(403);
        expect((await getSystem(request("/api/settings/system"))).status).toBe(403);
    });

    it("serve redacted logs filtered by level, ignoring a bogus level", async () => {
        guard.owner = true;
        recordLog("info", ["GET /status?X-Plex-Token=abc"]);
        recordLog("error", ["boom"]);

        const warnUp = (await (await getLogs(request("/api/settings/logs?level=warn"))).json()) as { lines: { text: string }[] };
        expect(warnUp.lines.map((l) => l.text)).toEqual(["boom"]);

        const bogus = (await (await getLogs(request("/api/settings/logs?level=nope&limit=abc"))).json()) as { lines: { text: string }[] };
        expect(bogus.lines.map((l) => l.text)).toEqual(["boom", "GET /status?X-Plex-Token=[redacted]"]);
    });

    it("serve system facts to the owner", async () => {
        guard.owner = true;
        const res = await getSystem(request("/api/settings/system"));
        expect(res.status).toBe(200);
        const body = (await res.json()) as { schemaVersion: number; latestSchemaVersion: number };
        expect(body.schemaVersion).toBe(body.latestSchemaVersion);
    });
});
