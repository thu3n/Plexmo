import type { PlexSession, SessionSummary } from "@/lib/plex";

export type DashboardSnapshot = {
  sessions: PlexSession[];
  summary: SessionSummary;
  updatedAt: string;
  appName?: string;
};

export type CachedServerSnapshot = DashboardSnapshot & {
  cachedAt: number;
};

// Marker for unreachable servers so we don't re-attempt live fetches every request.
// Cron will overwrite with a real snapshot if/when the server recovers.
type FailureRecord = {
  failedAt: number;
  message: string;
};

const globalAny = globalThis as unknown as {
  __plexmo_dashboard_cache?: Map<string, CachedServerSnapshot>;
  __plexmo_dashboard_failures?: Map<string, FailureRecord>;
};
const cache: Map<string, CachedServerSnapshot> =
  globalAny.__plexmo_dashboard_cache ?? new Map();
globalAny.__plexmo_dashboard_cache = cache;

const failures: Map<string, FailureRecord> =
  globalAny.__plexmo_dashboard_failures ?? new Map();
globalAny.__plexmo_dashboard_failures = failures;

export function setServerSnapshot(serverId: string, snapshot: DashboardSnapshot): void {
  cache.set(serverId, { ...snapshot, cachedAt: Date.now() });
  failures.delete(serverId);
}

export function getServerSnapshot(serverId: string): CachedServerSnapshot | undefined {
  return cache.get(serverId);
}

// Two missed 60s cron ticks. A server that stays unreachable this long has its
// last snapshot dropped — otherwise its final sessions kept rendering as live
// (tickers running) for as long as it was down. One transient failure is
// tolerated so cards don't blink out on a single timeout.
export const STALE_SNAPSHOT_MS = 2 * 60_000;

export function markServerFailure(serverId: string, message: string, now: number = Date.now()): void {
  failures.set(serverId, { failedAt: now, message });
  const cached = cache.get(serverId);
  if (cached && now - cached.cachedAt >= STALE_SNAPSHOT_MS) cache.delete(serverId);
}

export function getServerFailure(serverId: string): FailureRecord | undefined {
  return failures.get(serverId);
}

export function deleteServerSnapshot(serverId: string): void {
  cache.delete(serverId);
  failures.delete(serverId);
}
