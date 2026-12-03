import { Logger } from "@/lib/logger";
import { tautulliFetch } from "@/lib/tautulli-url";
import type { TautulliFullEntry } from "@/lib/tautulli-mapper";

// Stateless Tautulli API v2 fetch helpers extracted from the import orchestrator.
// Each takes the resolved `${url}/api/v2` base + apiKey and returns parsed data;
// none touch the import's mutable counters. Failures are logged and swallowed
// (returning empty/partial data) to match the original best-effort behavior.

export type SeriesMeta = { year?: number; guid?: string; imdb?: string; tmdb?: string; tvdb?: string };
export type MovieMeta = { guid?: string; imdb?: string; tmdb?: string };

/** Envelope every Tautulli API v2 command wraps its payload in. */
export type TautulliApiResponse<T> = {
    response?: { result?: string; message?: string; data?: T };
};

/** get_server_names row (multi-server fork). */
export type TautulliServerNameRow = { server_id: number | string; pms_name: string };

/** get_servers_info row (standard Tautulli). */
export type TautulliServerInfoRow = { machine_identifier?: string; name: string; id?: number | string };

/** get_activity session row — start-time field name varies by Tautulli version. */
export type TautulliActivitySession = {
    user?: string;
    rating_key?: number | string;
    started?: number | string;
    start_time?: number | string;
    date?: number | string;
};

/**
 * Raw get_history row. Field presence varies across Tautulli versions/forks,
 * so only the fields the importer reads are named; the rest pass through.
 */
export type TautulliHistoryApiRow = {
    row_id?: number | string | null;
    id?: number | string | null;
    reference_id?: number;
    /** Start time, unix seconds. */
    date: number;
    /** Stop time, unix seconds (0/null while the session is live). */
    stopped?: number | null;
    /** Play duration, seconds. */
    duration: number;
    user: string;
    user_id?: number;
    rating_key?: number | string;
    parent_rating_key?: number | string;
    grandparent_rating_key?: number | string;
    media_type?: string;
    player?: string;
    ip_address?: string;
    percent_complete?: number;
    [key: string]: unknown;
};

/** Mapper input built from an API row; open-ended because stream data merges extra keys onto it. */
export type TautulliCompatibleEntry = TautulliFullEntry & Record<string, unknown>;

/** Per-row stream detail from get_stream_data (the bulk API can't deliver these). */
export type TautulliStreamData = {
    video_decision?: string;
    audio_decision?: string;
    transcode_decision?: string;
    container?: string;
    video_codec?: string;
    audio_codec?: string;
    video_height?: number | string;
    audio_channels?: number | string;
    bitrate?: number | string;
    video_resolution?: string;
    stream_container?: string;
    stream_video_codec?: string;
    stream_audio_codec?: string;
    stream_video_decision?: string;
    stream_audio_decision?: string;
    stream_video_height?: number | string;
    stream_audio_channels?: number | string;
    stream_bitrate?: number | string;
    stream_video_resolution?: string;
};

/** RFC1918/loopback/link-local -> lan; anything else with an IP -> wan. */
export const deriveLocationFromIp = (ip?: string): string | undefined => {
    if (!ip) return undefined;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|::1|fe80:|fc|fd)/i.test(ip)) return "lan";
    return "wan";
};

/**
 * Fetch get_stream_data for many history row ids with a small worker pool.
 * Best-effort: failed rows are simply absent from the returned map.
 */
export async function fetchStreamDataBatch(
    apiUrl: string,
    apiKey: string,
    rowIds: (number | string)[],
    concurrency: number = 6
): Promise<Map<string, TautulliStreamData>> {
    const results = new Map<string, TautulliStreamData>();
    const queue = [...rowIds];

    const worker = async () => {
        for (;;) {
            const rowId = queue.shift();
            if (rowId === undefined) return;
            try {
                const res = await tautulliFetch(apiUrl, apiKey, { cmd: "get_stream_data", row_id: String(rowId) });
                if (!res.ok) continue;
                const json = await res.json();
                const data = json?.response?.data;
                if (data && typeof data === "object" && Object.keys(data).length > 0) {
                    results.set(String(rowId), data as TautulliStreamData);
                }
            } catch {
                // best-effort — row stays unenriched
            }
        }
    };

    await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
    return results;
}

/**
 * Merge get_stream_data fields onto a compatible entry (only when present) and
 * derive what the API can't express directly: lan/wan from the IP, and
 * view_offset from percent_complete so the watched/completion facts land.
 */
export function applyStreamData(
    entry: Record<string, unknown>,
    stream: TautulliStreamData | undefined,
    row: { percent_complete?: number; ip_address?: string }
): void {
    if (stream) {
        const set = (key: string, value: unknown) => {
            if (value !== undefined && value !== null && value !== "") entry[key] = value;
        };
        set("video_decision", stream.video_decision);
        set("audio_decision", stream.audio_decision);
        set("transcode_decision", stream.transcode_decision || entry.transcode_decision);
        set("container", stream.container);
        set("video_codec", stream.video_codec);
        set("audio_codec", stream.audio_codec);
        set("height", stream.video_height ? Number(stream.video_height) : undefined);
        set("audio_channels", stream.audio_channels);
        set("bitrate", stream.bitrate ? Number(stream.bitrate) : undefined);
        set("video_resolution", stream.video_resolution);
        set("stream_container", stream.stream_container);
        set("stream_video_codec", stream.stream_video_codec);
        set("stream_audio_codec", stream.stream_audio_codec);
        set("stream_video_decision", stream.stream_video_decision);
        set("stream_audio_decision", stream.stream_audio_decision);
        set("transcode_height", stream.stream_video_height ? Number(stream.stream_video_height) : undefined);
        set("transcode_audio_channels", stream.stream_audio_channels);
        set("stream_bitrate", stream.stream_bitrate ? Number(stream.stream_bitrate) : undefined);
        set("stream_video_resolution", stream.stream_video_resolution);
    }

    if (!entry.location) entry.location = deriveLocationFromIp(row.ip_address);

    // percent_complete is the API's only completion signal; reconstruct a
    // view offset against the same duration base the mapper uses so
    // percent/watched facts round-trip to Tautulli's own number.
    const duration = Number(entry.duration);
    if (entry.view_offset === undefined && row.percent_complete !== undefined && duration > 0) {
        entry.view_offset = Math.round((Number(row.percent_complete) / 100) * duration);
    }
}

/**
 * Build the Plexmo-compatible entry from a raw Tautulli history row, applying
 * any cached series/movie metadata. Pure (no counters, no DB writes) so it can
 * live outside the import orchestrator. Returns the entry ready for
 * mapTautulliToPlexmo; the caller still applies duration/user-resolution checks.
 */
export function buildCompatibleEntry(
    row: TautulliHistoryApiRow,
    sourceId: string,
    seriesMetaCache: Map<string, SeriesMeta>,
    movieMetaCache: Map<string, MovieMeta>,
): TautulliCompatibleEntry {
    // The API row only guarantees a subset of the mapper's columns (e.g. no
    // paused_counter/product on some forks); the mapper tolerates the gaps.
    const compatibleEntry = {
        ...row,
        id: row.row_id || row.id,
        reference_id: row.reference_id,
        server_id: parseInt(sourceId),
        started: row.date,
        stopped: row.stopped || (row.date + row.duration) || 0,
        duration: row.duration * 1000,
        title: row.title,
        parent_title: row.parent_title,
        grandparent_title: row.grandparent_title,
        year: row.year,
        media_type: row.media_type,
        thumb: row.thumb,
        parent_thumb: row.parent_thumb,
        grandparent_thumb: row.grandparent_thumb,
        player: row.player,
        user: row.user,
        ip_address: row.ip_address,
        platform: row.platform,
        transcode_decision: row.transcode_decision,
        imdb_id: row.imdb_id,
        tmdb_id: row.tmdb_id,
        tvdb_id: row.tvdb_id,
        grandparent_rating_key: row.grandparent_rating_key,
        parent_rating_key: row.parent_rating_key,
        guid: row.guid, // Sometimes available


        grandparent_guid: row.grandparent_guid, // Rare but possible
    } as unknown as TautulliCompatibleEntry;

    // Apply cached Series Metadata if available
    if (row.grandparent_rating_key) {
        const sMeta = seriesMetaCache.get(String(row.grandparent_rating_key));
        if (sMeta) {
            if (sMeta.year) compatibleEntry.grandparent_year = sMeta.year;
            if (sMeta.guid) compatibleEntry.grandparent_guid = sMeta.guid;
            // sMeta also has imdb/tmdb/tvdb for the SERIES
            if (sMeta.tmdb) compatibleEntry.tmdb_id = sMeta.tmdb; // Tautulli entry usually lacks these
            if (sMeta.imdb) compatibleEntry.imdb_id = sMeta.imdb;
            if (sMeta.tvdb) compatibleEntry.tvdb_id = sMeta.tvdb;
        }
    }

    // Apply cached Movie Metadata if available
    if (row.media_type === 'movie' && row.rating_key) {
        const mMeta = movieMetaCache.get(String(row.rating_key));
        if (mMeta) {
            if (mMeta.guid) compatibleEntry.plex_guid = mMeta.guid; // Use specific field to be safe
            if (mMeta.imdb) compatibleEntry.imdb_id = mMeta.imdb;
            if (mMeta.tmdb) compatibleEntry.tmdb_id = mMeta.tmdb;
        }
    }

    if (!compatibleEntry.stopped && compatibleEntry.started && row.duration) {
        compatibleEntry.stopped = compatibleEntry.started + row.duration;
    }

    return compatibleEntry;
}

/** A. Resolve Tautulli source server ids -> display names (fork + standard fallback). */
export async function resolveServerNames(apiUrl: string, apiKey: string): Promise<Record<string, string>> {
    const serverNames: Record<string, string> = {};
    try {
        // Try Fork First
        const nameRes = await tautulliFetch(apiUrl, apiKey, { cmd: "get_server_names" });
        if (nameRes.ok) {
            const nameJson = await nameRes.json();
            if (nameJson.response?.result === 'success' && Array.isArray(nameJson.response.data)) {
                nameJson.response.data.forEach((s: TautulliServerNameRow) => {
                    serverNames[s.server_id?.toString()] = s.pms_name;
                });
            }
        }

        // Try Standard Fallback (augment, don't overwrite if fork succeeded)
        const infoRes = await tautulliFetch(apiUrl, apiKey, { cmd: "get_servers_info" });
        if (infoRes.ok) {
            const infoJson = await infoRes.json();
            if (infoJson.response?.result === 'success') {
                const data = infoJson.response.data;
                const list = Array.isArray(data) ? data : [data];
                list.forEach((s: TautulliServerInfoRow) => {
                    // Standard uses machine_identifier often as key
                    if (s.machine_identifier) serverNames[s.machine_identifier] = s.name;
                    if (s.id) serverNames[s.id.toString()] = s.name;
                });
            }
        }
    } catch (e) {
        Logger.warn("Failed to resolve server names", e);
    }
    return serverNames;
}

/**
 * B. Pre-fetch active sessions to prevent importing "ghost" history of ongoing
 * items. Returns a map of "${user}-${rating_key}" -> started timestamp.
 */
export async function fetchActiveSessions(apiUrl: string, apiKey: string): Promise<Map<string, number>> {
    const activeSessionsMap = new Map<string, number>();
    try {
        const actRes = await tautulliFetch(apiUrl, apiKey, { cmd: "get_activity" });
        if (actRes.ok) {
            const actJson = await actRes.json();
            if (actJson.response?.result === 'success') {
                const sessions = actJson.response.data.sessions || [];
                sessions.forEach((s: TautulliActivitySession) => {
                    // We use a composite key of User + RatingKey.
                    // Matches what we see in history import.
                    if (s.user && s.rating_key) {
                        const key = `${s.user}-${s.rating_key}`;
                        // Tautulli fields for start time can vary: 'started', 'start_time', or 'date' (all usually seconds)
                        // We need to ensure we parse it as a number.
                        const rawStart = s.started || s.start_time || s.date || 0;
                        const startTs = parseInt(String(rawStart), 10);
                        activeSessionsMap.set(key, startTs);
                    }
                });
                Logger.info(`[Import] Found ${activeSessionsMap.size} active sessions to cross-reference.`);
                if (activeSessionsMap.size > 0) {
                    Logger.debug(`[Import] Active Session Sample Keys: ${Array.from(activeSessionsMap.keys()).slice(0, 3).join(', ')}`);
                }
            }
        }
    } catch (e) {
        Logger.warn("Failed to fetch active sessions", e);
    }
    return activeSessionsMap;
}

/** C. Total history record count for a single source server (0 on failure). */
export async function fetchServerCount(apiUrl: string, apiKey: string, sourceId: string): Promise<number> {
    try {
        const initRes = await tautulliFetch(apiUrl, apiKey, {
            cmd: "get_history",
            server_id: sourceId,
            length: 1,
            start: 0,
        });
        const initJson = await initRes.json();
        if (initJson.response?.result === 'success') {
            return initJson.response.data.recordsFiltered || 0;
        }
    } catch (e) {
        Logger.error(`Failed to get count for ${sourceId}`, e);
    }
    return 0;
}

/**
 * Populate the series metadata cache for any grandparent rating keys not yet
 * cached. Used to link episodes to their series (year/guid/external ids).
 */
export async function fetchSeriesMeta(apiUrl: string, apiKey: string, keys: Set<string>, cache: Map<string, SeriesMeta>): Promise<void> {
    if (keys.size === 0) return;
    // Fetch in chunks or sequentially? Tautulli might rate limit.
    Logger.info(`[Import] Fetching metadata for ${keys.size} new series...`);
    for (const key of keys) {
        try {
            const metaRes = await tautulliFetch(apiUrl, apiKey, { cmd: "get_metadata", rating_key: key });
            if (metaRes.ok) {
                const metaJson = await metaRes.json();
                const d = metaJson.response?.data;
                if (d) {
                    cache.set(key, {
                        year: d.year,
                        guid: d.guid,
                        imdb: d.imdb_id || d.imdb_id_s,
                        tmdb: d.tmdb_id,
                        tvdb: d.tvdb_id
                    });
                } else {
                    cache.set(key, {});
                }
            }
        } catch (e) {
            Logger.warn(`Failed to fetch metadata for GP Key ${key}`, e);
        }
    }
}

/** Populate the movie metadata cache for any movie rating keys not yet cached. */
export async function fetchMovieMeta(apiUrl: string, apiKey: string, keys: Set<string>, cache: Map<string, MovieMeta>): Promise<void> {
    if (keys.size === 0) return;
    Logger.info(`[Import] Fetching metadata for ${keys.size} movies...`);
    for (const key of keys) {
        try {
            const metaRes = await tautulliFetch(apiUrl, apiKey, { cmd: "get_metadata", rating_key: key });
            if (metaRes.ok) {
                const metaJson = await metaRes.json();
                const d = metaJson.response?.data;
                if (d) {
                    cache.set(key, {
                        guid: d.guid,
                        imdb: d.imdb_id || d.imdb_id_s,
                        tmdb: d.tmdb_id
                    });
                } else {
                    cache.set(key, {});
                }
            }
        } catch (e) {
            Logger.warn(`Failed to fetch metadata for Movie Key ${key}`, e);
        }
    }
}
