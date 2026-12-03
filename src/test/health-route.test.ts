import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
    it("reports ok without leaking anything else", async () => {
        const res = await GET();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ status: "ok" });
    });
});
