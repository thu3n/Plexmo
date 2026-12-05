import { db } from "../db";
import { Logger } from "../logger";
import { plexFetch, toArray } from "../plex/plex-client";
import type { PlexMediaContainer, PlexServerConfig } from "../plex/plex-types";
import { parsePlexPeople, replaceItemPeople } from "./library-people";
import { markPeopleFailed, markPeopleFetched, selectEnrichCandidates, type EnrichCandidate } from "./people-enrich-queue";

/**
 * Background credits enrichment: fetch /library/metadata/{ratingKey} for
 * queued items (people-enrich-queue.ts) and store their full Director/Role
 * list. Gentle on Plex: at most PEOPLE_CONCURRENCY requests in flight per
 * server, request starts spaced PEOPLE_SPACING_MS apart, and a server's run
 * stops after PEOPLE_MAX_CONSECUTIVE_FAILURES failures in a row (it is likely
 * down — the backoff state of untried items stays untouched). Runs only from
 * the post-library-sync job, never inside a request.
 */

export const PEOPLE_CONCURRENCY = 3;
export const PEOPLE_SPACING_MS = 150;
export const PEOPLE_MAX_CONSECUTIVE_FAILURES = 5;

export type EnrichServer = PlexServerConfig & { id: string };
export type MetadataFetcher = (server: EnrichServer, ratingKey: string) => Promise<unknown>;
export type EnrichResult = { attempted: number; fetched: number; failed: number; aborted: boolean };
export type EnrichOptions = {
    now?: () => number;
    fetchMetadata?: MetadataFetcher;
    sleep?: (ms: number) => Promise<void>;
    limit?: number;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Plex fetch with the shared client's timeout; the item is the container's first Video/Directory. */
const fetchItemMetadata: MetadataFetcher = async (server, ratingKey) => {
    const xml = (await plexFetch(`/library/metadata/${encodeURIComponent(ratingKey)}`, {}, server)) as PlexMediaContainer;
    const container = xml.MediaContainer ?? {};
    const item = [...toArray(container.Video), ...toArray(container.Directory)][0];
    if (!item) throw new Error(`No metadata item for ${ratingKey}`);
    return item;
};

const storePeople = db.transaction((serverId: string, candidate: EnrichCandidate, item: unknown) => {
    replaceItemPeople(serverId, candidate.ratingKey, parsePlexPeople(item), "metadata");
    markPeopleFetched(serverId, candidate);
});

export const enrichServerPeople = async (server: EnrichServer, options: EnrichOptions = {}): Promise<EnrichResult> => {
    const now = options.now ?? Date.now;
    const fetchMetadata = options.fetchMetadata ?? fetchItemMetadata;
    const sleep = options.sleep ?? defaultSleep;
    const queue = selectEnrichCandidates(server.id, now(), options.limit);
    const result: EnrichResult = { attempted: 0, fetched: 0, failed: 0, aborted: false };
    let consecutiveFailures = 0;
    let lastStart = Number.NEGATIVE_INFINITY;
    let gate: Promise<void> = Promise.resolve();

    // Workers take turns through one gate and wait out the spacing from the
    // previous ACTUAL start, so a late timer can never bunch two requests.
    const claimSlot = (): Promise<void> => {
        gate = gate.then(async () => {
            const wait = lastStart + PEOPLE_SPACING_MS - now();
            if (wait > 0) await sleep(wait);
            lastStart = now();
        });
        return gate;
    };

    const worker = async () => {
        for (let candidate = queue.shift(); candidate; candidate = queue.shift()) {
            if (result.aborted) return;
            await claimSlot();
            if (result.aborted) return;
            result.attempted += 1;
            try {
                const item = await fetchMetadata(server, candidate.ratingKey);
                storePeople(server.id, candidate, item);
                result.fetched += 1;
                consecutiveFailures = 0;
            } catch (e) {
                // Plex HTTP/XML boundary: back the item off, count toward the server cut-off.
                result.failed += 1;
                markPeopleFailed(server.id, candidate.ratingKey, now());
                consecutiveFailures += 1;
                if (consecutiveFailures >= PEOPLE_MAX_CONSECUTIVE_FAILURES && !result.aborted) {
                    result.aborted = true;
                    Logger.warn(`[PeopleEnrich] ${server.name}: ${consecutiveFailures} failures in a row, stopping this run`, e);
                }
            }
        }
    };

    await Promise.all(Array.from({ length: PEOPLE_CONCURRENCY }, worker));
    return result;
};
