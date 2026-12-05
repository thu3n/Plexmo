import { createJob, updateJob } from "../jobs";
import { Logger } from "../logger";
import { listInternalServers } from "../servers";
import { enrichServerPeople, type EnrichOptions, type EnrichResult } from "./people-enrich";

/**
 * Tracked run of the people enrichment over every monitored server, kicked
 * after each successful library sync. Recorded in the jobs table (Settings →
 * Jobs) as PEOPLE_ENRICH_JOB_TYPE. One run per process at a time; a kick
 * while one is running is dropped — the next sync re-queues the leftovers.
 */

export const PEOPLE_ENRICH_JOB_TYPE = "people_enrich";
const PERCENT = 100;

type EnrichGlobal = typeof globalThis & { __plexmo_people_enrich_running?: boolean };
const enrichGlobal = globalThis as EnrichGlobal;

export const isPeopleEnrichmentRunning = (): boolean => enrichGlobal.__plexmo_people_enrich_running === true;

const summarize = (results: EnrichResult[]): string => {
    const fetched = results.reduce((n, r) => n + r.fetched, 0);
    const failed = results.reduce((n, r) => n + r.failed, 0);
    const aborted = results.filter((r) => r.aborted).length;
    return `Fetched credits for ${fetched} items, ${failed} failed${aborted > 0 ? `, ${aborted} server(s) stopped early` : ""}`;
};

/** Returns the run's promise (await it in tests), or null when one is already running. */
export const startPeopleEnrichment = (options: EnrichOptions = {}): Promise<void> | null => {
    if (isPeopleEnrichmentRunning()) return null;
    enrichGlobal.__plexmo_people_enrich_running = true;

    const run = async () => {
        const servers = await listInternalServers();
        if (servers.length === 0) return;
        // SQLite boundary: a failed job insert (recovery mode) must not leave the flag set.
        const job = createJob(PEOPLE_ENRICH_JOB_TYPE);
        updateJob(job.id, { status: "running", message: "Fetching cast & crew", totalItems: servers.length });
        try {
            let done = 0;
            const results = await Promise.all(
                servers.map(async (server) => {
                    const result = await enrichServerPeople(
                        { id: server.id, name: server.name, baseUrl: server.baseUrl, token: server.token },
                        options,
                    ).catch((e: unknown): EnrichResult => {
                        Logger.error(`[PeopleEnrich] ${server.name} failed:`, e);
                        return { attempted: 0, fetched: 0, failed: 0, aborted: true };
                    });
                    done += 1;
                    updateJob(job.id, { progress: Math.round((done / servers.length) * PERCENT), itemsProcessed: done });
                    return result;
                }),
            );
            const message = summarize(results);
            updateJob(job.id, { status: "completed", progress: PERCENT, message });
            Logger.info(`[PeopleEnrich] ${message}`);
        } catch (e) {
            updateJob(job.id, { status: "failed", message: e instanceof Error ? e.message : String(e) });
            throw e;
        }
    };

    return run()
        .catch((e: unknown) => Logger.error("[PeopleEnrich] Run failed:", e))
        .finally(() => {
            enrichGlobal.__plexmo_people_enrich_running = false;
        });
};

/** Fire-and-forget kick used after a library sync completes. */
export const kickPeopleEnrichment = (): void => {
    void startPeopleEnrichment();
};
