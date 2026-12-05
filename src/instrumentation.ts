
export async function register() {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
        // First, so startup lines land in Settings → Jobs → Recent logs too.
        const { installConsoleCapture } = await import('@/lib/log-buffer');
        installConsoleCapture();

        // Resolve the JWT signing secret BEFORE any request is served —
        // env override, else persisted in the config volume so sessions
        // survive restarts and image upgrades.
        const { ensureJwtSecret } = await import('@/lib/jwt-secret');
        ensureJwtSecret();

        // Only run on the server side
        const { runCronJob } = await import('@/lib/cron');

        // Prevent multiple intervals in dev mode with global variable
        const globalAny = global as typeof globalThis & {
            __plexmo_cron_interval?: ReturnType<typeof setInterval>;
            __plexmo_library_interval?: ReturnType<typeof setInterval>;
        };
        if (!globalAny.__plexmo_cron_interval) {
            // 0. Reclaim jobs that a crash or redeploy left mid-flight. Must run
            // before anything creates a new job row, or it would fail its own.
            const { reclaimInterruptedJobs } = await import('@/lib/jobs');
            const reclaimed = reclaimInterruptedJobs();
            if (reclaimed > 0) console.log(`[Jobs] Reclaimed ${reclaimed} job(s) interrupted by a restart.`);

            // 1. Initial Sync
            runCronJob().catch(console.error);

            // Set up interval for subsequent syncs (every 60 seconds)
            globalAny.__plexmo_cron_interval = setInterval(() => {
                runCronJob().catch(console.error);
            }, 60000);

            // 2. Start WebSocket Listener (Real-time)
            const { startPlexListener } = await import('@/lib/plex-listener');
            startPlexListener().catch(e => console.error("Failed to start listener:", e));

            // 3. Backfill server natural keys (machineIdentifier/owner) — the
            // schema migration is synchronous and cannot do network I/O.
            const { backfillServerIdentities } = await import('@/lib/server-identity-backfill');
            backfillServerIdentities().catch(e => console.error("Server identity backfill failed:", e));

            // 4. Library inventory sync — cheap enough to run at startup, then
            // every 6 hours (library churn is slow compared to sessions).
            // Tracked runs record jobs-table rows (Settings → Jobs).
            const LIBRARY_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
            const { syncAllLibraries } = await import('@/lib/library/library-sync');
            const { startTrackedLibrarySync } = await import('@/lib/library/sync-job');
            // Cast & crew enrichment follows each completed sync (people-enrich-job.ts).
            const { kickPeopleEnrichment } = await import('@/lib/library/people-enrich-job');
            startTrackedLibrarySync("all libraries", syncAllLibraries, kickPeopleEnrichment);
            globalAny.__plexmo_library_interval = setInterval(() => {
                startTrackedLibrarySync("all libraries", syncAllLibraries, kickPeopleEnrichment);
            }, LIBRARY_SYNC_INTERVAL_MS);
        }
    }
}
