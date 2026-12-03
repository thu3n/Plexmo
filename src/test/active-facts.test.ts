import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { pausedSinceByKey } from "@/lib/history/active-facts";

describe("pausedSinceByKey", () => {
    it("keys paused sessions like PlexSession.id and skips playing ones", () => {
        const insert = db.prepare(
            `INSERT INTO active_sessions (serverId, sessionKey, userId, user, title, ratingKey, startTime, lastSeen, pausedCounter, pausedSince)
             VALUES ('srv-a', ?, '1', 'u', 'T', '1', 0, 0, 0, ?)`
        );
        insert.run("7", 1_000);
        insert.run("8", null);

        expect([...pausedSinceByKey()]).toEqual([["srv-a:7", 1_000]]);
    });
});
