import { describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb, migrateTo } from "./db-helper";

const insertRow = (db: Database.Database, id: string, type: string, subtitle: string, importSource: string | null = null) => {
    db.prepare(
        `INSERT INTO activity_history (id, serverId, user, title, subtitle, ratingKey, startTime, stopTime, duration,
           meta_json, pausedCounter, importSource)
         VALUES (?, 'srv-a', 'u', 'Title', ?, '1', 0, 1000, 1, ?, 0, ?)`
    ).run(id, subtitle, JSON.stringify({ type }), importSource);
};

const subtitleOf = (db: Database.Database, id: string) =>
    (db.prepare("SELECT subtitle FROM activity_history WHERE id = ?").get(id) as { subtitle: string | null }).subtitle;

describe("migration v21: movie_subtitle_cleanup", () => {
    it("drops plot summaries stored as movie subtitles, keeps episode markers", () => {
        const db = createTestDb(20);
        insertRow(db, "movie", "movie", "A long plot summary about a whale.");
        insertRow(db, "episode", "episode", "S1 E2");
        insertRow(db, "imported", "movie", "Kept as imported", "tautulli");
        migrateTo(db, 21);

        expect(subtitleOf(db, "movie")).toBeNull();
        expect(subtitleOf(db, "episode")).toBe("S1 E2");
        expect(subtitleOf(db, "imported")).toBe("Kept as imported");
        db.close();
    });
});
