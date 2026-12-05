// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

const cookieJar: Record<string, string> = {};
vi.mock("next/headers", () => ({
    cookies: async () => ({
        get: (name: string) => (cookieJar[name] ? { name, value: cookieJar[name] } : undefined),
    }),
}));
vi.mock("@/lib/servers", () => ({ hasCompletedSetup: () => true }));
vi.mock("@/lib/api-auth", () => ({ validateApiKey: () => true }));

import { authorizeApiKeyOrSession, requireSession } from "@/lib/auth-guard";
import { createSession } from "@/lib/jwt";

const request = () => new Request("http://plexmo.local/api/stats/wrapped/consent", { method: "PUT" });
const OWNER = { id: "1000", username: "o", email: "o@x", thumb: "", accessToken: "t", role: "owner" as const };

beforeAll(() => {
    process.env.JWT_SECRET = "test-secret-for-require-session-0123456789";
});
beforeEach(() => {
    for (const key of Object.keys(cookieJar)) delete cookieJar[key];
});

describe("requireSession", () => {
    it("rejects API-key callers that authorizeApiKeyOrSession would admit", async () => {
        expect((await authorizeApiKeyOrSession(request()))?.scope.role).toBe("api");
        expect(await requireSession(request())).toBeNull();
    });

    it("admits a plexmo_session cookie", async () => {
        cookieJar.plexmo_session = await createSession(OWNER);
        expect((await requireSession(request()))?.id).toBe("1000");
    });

    it("still admits a verified legacy token during the migration window", async () => {
        cookieJar.token = await createSession(OWNER);
        expect((await requireSession(request()))?.id).toBe("1000");
    });

    it("rejects an unverifiable cookie", async () => {
        cookieJar.plexmo_session = "garbage";
        expect(await requireSession(request())).toBeNull();
    });
});
