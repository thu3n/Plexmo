import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { addHistoryEntry } from "@/lib/history";

describe("user activity summary", () => {
    it("adds watch time, not wallclock, for a new history row", () => {
        addHistoryEntry({
            id: "h-1",
            serverId: "srv-a",
            userId: "acc-9",
            user: "Viewer",
            title: "Movie",
            ratingKey: "1",
            startTime: 0,
            stopTime: 3_600_000,
            duration: 3_600,
            pausedCounter: 1_200,
            bufferCounter: 300,
        });

        const row = db
            .prepare("SELECT total_duration FROM user_activity_summary WHERE accountId = 'acc-9'")
            .get() as { total_duration: number };
        expect(row.total_duration).toBe(2_100);
    });
});
