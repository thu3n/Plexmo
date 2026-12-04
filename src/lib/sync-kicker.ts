/**
 * Rate-limits WebSocket-triggered syncs without ever dropping the last event.
 *
 * Plex sends a burst of "playing" notifications around every state change.
 * Syncing on each one is wasteful, but discarding the ones inside the cooldown
 * lost real changes: a stop that arrived while a sync was running, or two
 * viewers stopping a second apart, left their cards on the dashboard until the
 * next 60s cron tick. Events inside the cooldown now schedule one trailing run.
 * Overlap with a running sync is handled by runCronJob's own single-flight.
 */
export type SyncKicker = { kick: () => void; cancel: () => void };

type Timers = {
    now: () => number;
    setTimeout: (fn: () => void, ms: number) => unknown;
    clearTimeout: (handle: unknown) => void;
};

const realTimers: Timers = {
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

export function createSyncKicker(run: () => void, cooldownMs: number, timers: Timers = realTimers): SyncKicker {
    let lastRunAt = Number.NEGATIVE_INFINITY;
    let trailing: unknown = null;

    const fire = () => {
        trailing = null;
        lastRunAt = timers.now();
        run();
    };

    return {
        kick() {
            const wait = lastRunAt + cooldownMs - timers.now();
            if (wait <= 0 && trailing === null) {
                fire();
            } else if (trailing === null) {
                trailing = timers.setTimeout(fire, Math.max(wait, 0));
            }
        },
        cancel() {
            if (trailing !== null) timers.clearTimeout(trailing);
            trailing = null;
        },
    };
}
