import { describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb, migrateTo } from "./db-helper";

const insertRow = (db: Database.Database, id: string, duration: number, playDuration: number | null) => {
    db.prepare(
        `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration,
           pausedCounter, play_duration)
         VALUES (?, 'srv-a', 'acc-1', 'u', 'T', '1', 0, 1000, ?, 0, ?)`
    ).run(id, duration, playDuration);
};

describe("migration v22: summary_play_time", () => {
    it("rebuilds per-user totals on play time, not wallclock", () => {
        const db = createTestDb(21);
        // Paused overnight: 12h wallclock, 30 min watched.
        insertRow(db, "zombie", 43_200, 1_800);
        // Pre-v5 row without play time falls back to duration.
        insertRow(db, "legacy", 600, null);
        migrateTo(db, 22);

        const row = db
            .prepare("SELECT total_count, total_duration FROM user_activity_summary WHERE accountId = 'acc-1' AND serverId = 'srv-a'")
            .get() as { total_count: number; total_duration: number };
        expect(row).toEqual({ total_count: 2, total_duration: 2_400 });
        db.close();
    });
});
