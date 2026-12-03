import type Database from "better-sqlite3";
import { Logger } from "./logger";

/**
 * Keep the query planner's statistics fresh. SQLite's guidance for
 * long-lived connections: `PRAGMA optimize=0x10002` on open (0x10000 = examine
 * every table, since a fresh connection has no query history), then again
 * periodically. It only ANALYZEs tables whose stats are stale and self-limits
 * on large databases (3.46+), so it is cheap. Stale or missing stats are how
 * statistics queries degrade into full scans as history grows.
 */
const OPTIMIZE_PRAGMA = "optimize=0x10002";
export const OPTIMIZE_INTERVAL_MS = 24 * 60 * 60 * 1000;

type OptimizeGlobal = typeof globalThis & { __plexmo_db_optimized_at?: number };
const optimizeGlobal = globalThis as OptimizeGlobal;

export const optimizeDatabase = (db: Database.Database, now: number = Date.now()): void => {
    try {
        const started = Date.now();
        db.pragma(OPTIMIZE_PRAGMA);
        optimizeGlobal.__plexmo_db_optimized_at = now;
        Logger.info(`[DB] PRAGMA optimize done in ${Date.now() - started} ms.`);
    } catch (e) {
        Logger.error("[DB] PRAGMA optimize failed:", e);
    }
};

/** Daily re-run from the cron tick; the first run happens at startup in db.ts. */
export const optimizeDatabaseIfDue = (db: Database.Database, now: number = Date.now()): void => {
    const last = optimizeGlobal.__plexmo_db_optimized_at ?? 0;
    if (now - last >= OPTIMIZE_INTERVAL_MS) optimizeDatabase(db, now);
};
