import { describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb, migrateTo } from "./db-helper";
import { LATEST_SCHEMA_VERSION } from "@/lib/migrations";

const columnsOf = (db: Database.Database, table: string): string[] =>
    (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

const indexExists = (db: Database.Database, name: string): boolean =>
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = ?").get(name) !== undefined;

describe("migration v24: wrapped_rewind", () => {
    it("upgrades a v23 database and keeps existing library rows", () => {
        const db = createTestDb(23);
        db.prepare(
            `INSERT INTO library_items (serverId, ratingKey, sectionKey, type, title, syncedAt)
             VALUES ('srv-a', '1', '1', 'movie', 'Heat', 0)`
        ).run();

        migrateTo(db, 24);

        const row = db.prepare("SELECT title, plexUpdatedAt, peopleFetchedFor, peopleAttempts, peopleRetryAt FROM library_items").get();
        expect(row).toEqual({ title: "Heat", plexUpdatedAt: null, peopleFetchedFor: null, peopleAttempts: 0, peopleRetryAt: null });
        expect(indexExists(db, "idx_history_user_start")).toBe(true);
        expect(indexExists(db, "idx_library_item_people_person")).toBe(true);
        expect(indexExists(db, "idx_wrapped_share_links_account")).toBe(true);
        db.close();
    });

    it("creates the people, share and consent tables", () => {
        const db = createTestDb();
        expect(columnsOf(db, "library_item_people")).toEqual([
            "serverId", "ratingKey", "kind", "personKey", "name", "character", "thumb", "ordinal", "source",
        ]);
        expect(columnsOf(db, "wrapped_share_links")).toEqual([
            "id", "tokenHash", "accountId", "year", "serverIds", "payloadJson",
            "createdAt", "expiresAt", "revokedAt", "lastViewedAt", "viewCount",
        ]);
        expect(columnsOf(db, "wrapped_taste_consent")).toEqual(["accountId", "visibility", "updatedAt"]);
        expect(columnsOf(db, "wrapped_consent_events")).toEqual(["id", "accountId", "action", "at"]);
        db.close();
    });

    it("enforces the CHECK and UNIQUE constraints", () => {
        const db = createTestDb();
        const person = db.prepare(
            `INSERT INTO library_item_people (serverId, ratingKey, kind, personKey, name, ordinal, source)
             VALUES ('s', '1', ?, 'p', 'N', 0, ?)`
        );
        person.run("director", "listing");
        expect(() => person.run("writer", "listing")).toThrow();
        expect(() => person.run("actor", "guess")).toThrow();
        expect(() =>
            db.prepare("INSERT INTO wrapped_taste_consent (accountId, visibility, updatedAt) VALUES ('a', 'public', 0)").run()
        ).toThrow();
        const share = db.prepare(
            `INSERT INTO wrapped_share_links (id, tokenHash, accountId, year, payloadJson, createdAt, expiresAt)
             VALUES (?, 'h', 'a', 2026, '{}', 0, 1)`
        );
        share.run("1");
        expect(() => share.run("2")).toThrow();
        db.close();
    });

    it("is recorded in schema_migrations", () => {
        const db = createTestDb();
        const row = db.prepare("SELECT name FROM schema_migrations WHERE version = 24").get() as { name: string };
        expect(row.name).toBe("wrapped_rewind");
        expect(LATEST_SCHEMA_VERSION).toBe(24);
        db.close();
    });
});
