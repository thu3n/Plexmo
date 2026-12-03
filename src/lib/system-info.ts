import { statSync } from "node:fs";
import { db } from "./db";
import { resolveDbPath } from "./config-dir";
import { LATEST_SCHEMA_VERSION } from "./migrations";

/**
 * Runtime facts for Settings → About → System and the "copy diagnostics"
 * block in issue reports. Owner-only (the route enforces it): it names the
 * database path. No tokens, users or server URLs.
 */
export type SystemInfo = {
    schemaVersion: number | null;
    latestSchemaVersion: number;
    databasePath: string;
    databaseBytes: number | null;
    historyRows: number;
    activeSessions: number;
    monitoredServers: number;
    nodeVersion: string;
    platform: string;
    timeZone: string;
    uptimeSeconds: number;
    memoryRssBytes: number;
};

/** Main file plus WAL/SHM, which hold unflushed pages in production. */
const fileBytes = (path: string): number | null => {
    let total = 0;
    let found = false;
    for (const suffix of ["", "-wal", "-shm"]) {
        try {
            total += statSync(`${path}${suffix}`).size;
            found = true;
        } catch {
            // Sidecar files only exist in WAL mode / while open.
        }
    }
    return found ? total : null;
};

const countOf = (sql: string): number => (db.prepare(sql).get() as { n: number }).n;

export const getSystemInfo = (): SystemInfo => {
    const databasePath = resolveDbPath();
    const schema = db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number | null };
    return {
        schemaVersion: schema.v,
        latestSchemaVersion: LATEST_SCHEMA_VERSION,
        databasePath,
        databaseBytes: fileBytes(databasePath),
        historyRows: countOf("SELECT COUNT(*) AS n FROM activity_history"),
        activeSessions: countOf("SELECT COUNT(*) AS n FROM active_sessions"),
        monitoredServers: countOf("SELECT COUNT(*) AS n FROM servers WHERE archivedAt IS NULL AND disabledAt IS NULL"),
        nodeVersion: process.version,
        platform: `${process.platform}/${process.arch}`,
        timeZone: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
        uptimeSeconds: Math.round(process.uptime()),
        memoryRssBytes: process.memoryUsage().rss,
    };
};
