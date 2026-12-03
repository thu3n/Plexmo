import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { getSystemInfo } from "@/lib/system-info";
import { buildDiagnostics } from "@/features/settings/components/about/SystemCard";

describe("system info", () => {
    it("reports the applied schema against the latest one", () => {
        const info = getSystemInfo();
        expect(info.schemaVersion).toBe(info.latestSchemaVersion);
        expect(info.historyRows).toBe(0);
        expect(info.nodeVersion).toBe(process.version);
    });

    it("builds a diagnostics block without paths or secrets", () => {
        const text = buildDiagnostics({ ...getSystemInfo(), databasePath: "/app/config/plex-monitor.db" }, "1.3.3");
        expect(text).toContain("Plexmo: v1.3.3");
        expect(text).toContain("(current)");
        expect(text).not.toContain("/app/config");
    });
});
