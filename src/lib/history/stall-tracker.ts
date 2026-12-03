/**
 * Sessions whose playback position stood still during the last sync interval
 * while Plex still called them active — the "frozen but says playing" client.
 * Session sync records it; the dashboard reads it. Lives on globalThis so the
 * instrumentation (cron) bundle and the API route bundle share one set.
 * Keys are PlexSession.id ("<serverId>:<streamKey>").
 */

type StallGlobal = typeof globalThis & { __plexmo_stalled_sessions?: Set<string> };
const stallGlobal = globalThis as StallGlobal;
const stalled = (stallGlobal.__plexmo_stalled_sessions ??= new Set<string>());

export const stallKeyOf = (serverId: string, streamKey: string): string => `${serverId}:${streamKey}`;

export const recordStall = (key: string, stalledSeconds: number): void => {
    if (stalledSeconds > 0) stalled.add(key);
    else stalled.delete(key);
};

/** Drop a server's entries for sessions no longer live. */
export const retainStalls = (serverId: string, liveKeys: ReadonlySet<string>): void => {
    const prefix = `${serverId}:`;
    for (const key of stalled) {
        if (key.startsWith(prefix) && !liveKeys.has(key)) stalled.delete(key);
    }
};

export const isStalled = (key: string): boolean => stalled.has(key);
