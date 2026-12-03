import { describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb, migrateTo } from "./db-helper";

const columnsOf = (db: Database.Database, table: string): string[] =>
    (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

const insertRow = (
    db: Database.Database,
    id: string,
    opts: { state: string; offsetMs: number; duration: number; paused?: number; importSource?: string }
) => {
    const meta = JSON.stringify({ state: opts.state, viewOffset: opts.offsetMs });
    db.prepare(
        `INSERT INTO activity_history (id, serverId, user, title, ratingKey, startTime, stopTime, duration,
           meta_json, pausedCounter, view_offset_ms, play_duration, importSource)
         VALUES (?, 'srv-a', 'u', 'Whalefall', '1', 0, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id, opts.duration * 1000, opts.duration, meta, opts.paused ?? 0, opts.offsetMs,
        opts.duration - (opts.paused ?? 0), opts.importSource ?? null
    );
};

const rowOf = (db: Database.Database, id: string) =>
    db.prepare("SELECT play_duration, bufferCounter FROM activity_history WHERE id = ?").get(id) as {
        play_duration: number;
        bufferCounter: number | null;
    };

describe("migration v20: buffer_counter", () => {
    it("adds stall columns to active_sessions and activity_history", () => {
        const db = createTestDb();
        expect(columnsOf(db, "active_sessions")).toEqual(expect.arrayContaining(["bufferCounter", "lastViewOffset"]));
        expect(columnsOf(db, "activity_history")).toContain("bufferCounter");
        db.close();
    });

    it("moves stall time out of play time for sessions that ended buffering", () => {
        const db = createTestDb(19);
        // The Whalefall case: 1095s logged, frozen at 895s while buffering.
        insertRow(db, "stuck", { state: "buffering", offsetMs: 895_000, duration: 1095 });
        migrateTo(db, 20);

        expect(rowOf(db, "stuck")).toEqual({ play_duration: 895, bufferCounter: 200 });
        db.close();
    });

    it("leaves rows it cannot prove alone", () => {
        const db = createTestDb(19);
        // Ended "playing" past its position — could be a rewind, not provable.
        insertRow(db, "rewind", { state: "playing", offsetMs: 300_000, duration: 1800 });
        // Ended buffering but play time fits within the position.
        insertRow(db, "fits", { state: "buffering", offsetMs: 2_000_000, duration: 1200 });
        // Imported rows carry no live state.
        insertRow(db, "import", { state: "buffering", offsetMs: 100_000, duration: 1200, importSource: "tautulli" });
        migrateTo(db, 20);

        expect(rowOf(db, "rewind")).toEqual({ play_duration: 1800, bufferCounter: null });
        expect(rowOf(db, "fits")).toEqual({ play_duration: 1200, bufferCounter: null });
        expect(rowOf(db, "import")).toEqual({ play_duration: 1200, bufferCounter: null });
        db.close();
    });

    it("is recorded in schema_migrations", () => {
        const db = createTestDb();
        const row = db.prepare("SELECT name FROM schema_migrations WHERE version = 20").get() as { name: string };
        expect(row.name).toBe("buffer_counter");
        db.close();
    });
});
