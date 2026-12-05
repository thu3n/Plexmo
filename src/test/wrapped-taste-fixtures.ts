import type Database from "better-sqlite3";

/**
 * Seed helpers for taste-match / share tests. Six movies with one genre each
 * on server srv-a (and mirrored on srv-b); plays are qualified (95 %) and on
 * distinct days so every row counts as its own qualified play.
 */

export const TASTE_YEAR = 2026;
export const GENRE_OF: Record<number, string> = { 1: "Drama", 2: "Drama", 3: "Comedy", 4: "Comedy", 5: "Horror", 6: "Horror" };
const PLAY_SECONDS = 3600;
const QUALIFIED_PERCENT = 95;

export const seedTasteCatalog = (db: Database.Database): void => {
    for (const table of [
        "activity_history", "library_item_genres", "library_items", "media_items", "user_identities",
        "wrapped_taste_consent", "wrapped_consent_events", "wrapped_share_links", "settings", "servers", "allowed_users",
    ]) {
        db.prepare(`DELETE FROM ${table}`).run();
    }
    for (const [id, name] of [["srv-a", "Alpha"], ["srv-b", "Beta"]]) {
        db.prepare("INSERT INTO servers (id, name, baseUrl, token, createdAt, updatedAt) VALUES (?, ?, 'http://x', 't', 'x', 'x')").run(id, name);
    }
    for (const [idText, genre] of Object.entries(GENRE_OF)) {
        const id = Number(idText);
        db.prepare(
            `INSERT INTO media_items (id, type, title, year, createdAt, updatedAt) VALUES (?, 'movie', ?, 2020, '2026-01-01', '2026-01-01')`,
        ).run(id, `Movie ${id}`);
        for (const serverId of ["srv-a", "srv-b"]) {
            db.prepare(
                `INSERT INTO library_items (serverId, ratingKey, sectionKey, mediaId, type, title, thumb, syncedAt)
                 VALUES (?, ?, '1', ?, 'movie', ?, ?, 0)`,
            ).run(serverId, `rk${id}`, id, `Movie ${id}`, `/library/metadata/rk${id}/thumb/1`);
            db.prepare("INSERT INTO library_item_genres (serverId, ratingKey, genre) VALUES (?, ?, ?)").run(serverId, `rk${id}`, genre);
        }
    }
};

let rowId = 0;

/** `count` qualified plays cycling through `titles`, one per day from Jan 2. */
export const seedPlays = (
    db: Database.Database,
    userId: string,
    titles: number[],
    { count = 10, serverId = "srv-a" }: { count?: number; serverId?: string } = {},
): void => {
    for (let i = 0; i < count; i++) {
        const mediaId = titles[i % titles.length];
        const start = new Date(TASTE_YEAR, 0, 2 + i, 20).getTime();
        rowId += 1;
        db.prepare(
            `INSERT INTO activity_history
             (id, serverId, userId, user, title, ratingKey, mediaId, startTime, stopTime, duration, play_duration, percent_complete)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
            `h${rowId}`, serverId, userId, userId, `Movie ${mediaId}`, `rk${mediaId}`, mediaId,
            start, start + PLAY_SECONDS * 1000, PLAY_SECONDS, PLAY_SECONDS, QUALIFIED_PERCENT,
        );
    }
};

export const seedIdentity = (db: Database.Database, accountId: string, title: string, extra: { email?: string; thumb?: string } = {}): void => {
    db.prepare(
        "INSERT INTO user_identities (accountId, username, title, email, thumb, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, 'x', 'x')",
    ).run(accountId, title.toLowerCase(), title, extra.email ?? null, extra.thumb ?? null);
};
