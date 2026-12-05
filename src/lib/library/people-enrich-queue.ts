import { db } from "../db";

/**
 * Work queue for the people enrichment (people-enrich.ts), kept in
 * library_items (migration v24). An item needs credits when they were never
 * fetched or Plex changed it since (peopleFetchedFor ≠ plexUpdatedAt), and it
 * is not cooling down after a failure. Played titles go first so Rewind's
 * cast card fills before the long tail of the library.
 */

/** Ceiling per server and run — the rest waits for the next library sync. */
export const PEOPLE_ITEMS_PER_SERVER_RUN = 400;
/** First retry delay; doubles per consecutive failure of the item. */
export const PEOPLE_BACKOFF_BASE_MS = 15 * 60_000;
export const PEOPLE_BACKOFF_MAX_MS = 24 * 60 * 60_000;
/** peopleFetchedFor value for items whose listing carried no updatedAt. */
const UNKNOWN_UPDATED_AT = 0;
const ENRICHED_TYPES = ["movie", "show"];

export type EnrichCandidate = { ratingKey: string; plexUpdatedAt: number | null };

/** Delay before the next attempt after `attempts` consecutive failures (≥ 1). */
export const backoffDelayMs = (attempts: number): number =>
    Math.min(PEOPLE_BACKOFF_MAX_MS, PEOPLE_BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));

const selectCandidates = db.prepare(`
  WITH played AS (
    SELECT DISTINCT COALESCE(m.showMediaId, m.id) AS mid
    FROM media_items m
    WHERE m.id IN (SELECT DISTINCT mediaId FROM activity_history WHERE mediaId IS NOT NULL)
  )
  SELECT li.ratingKey AS ratingKey, li.plexUpdatedAt AS plexUpdatedAt
  FROM library_items li
  WHERE li.serverId = ?
    AND li.type IN (${ENRICHED_TYPES.map(() => "?").join(",")})
    AND (li.peopleFetchedFor IS NULL OR li.peopleFetchedFor != COALESCE(li.plexUpdatedAt, ${UNKNOWN_UPDATED_AT}))
    AND (li.peopleRetryAt IS NULL OR li.peopleRetryAt <= ?)
  ORDER BY CASE WHEN li.mediaId IN (SELECT mid FROM played) THEN 0 ELSE 1 END,
           li.addedAt DESC, li.ratingKey
  LIMIT ?
`);

export const selectEnrichCandidates = (
    serverId: string,
    now: number,
    limit: number = PEOPLE_ITEMS_PER_SERVER_RUN,
): EnrichCandidate[] => selectCandidates.all(serverId, ...ENRICHED_TYPES, now, limit) as EnrichCandidate[];

const markFetchedStmt = db.prepare(`
  UPDATE library_items SET peopleFetchedFor = ?, peopleAttempts = 0, peopleRetryAt = NULL
  WHERE serverId = ? AND ratingKey = ?
`);

const attemptsOf = db.prepare("SELECT peopleAttempts AS attempts FROM library_items WHERE serverId = ? AND ratingKey = ?");
const markFailedStmt = db.prepare(`
  UPDATE library_items SET peopleAttempts = ?, peopleRetryAt = ? WHERE serverId = ? AND ratingKey = ?
`);

/** Credits stored for this Plex version of the item. */
export const markPeopleFetched = (serverId: string, candidate: EnrichCandidate): void => {
    markFetchedStmt.run(candidate.plexUpdatedAt ?? UNKNOWN_UPDATED_AT, serverId, candidate.ratingKey);
};

/** One more failure: push the next attempt out exponentially, capped at a day. */
export const markPeopleFailed = (serverId: string, ratingKey: string, now: number): void => {
    const row = attemptsOf.get(serverId, ratingKey) as { attempts: number } | undefined;
    const attempts = (row?.attempts ?? 0) + 1;
    markFailedStmt.run(attempts, now + backoffDelayMs(attempts), serverId, ratingKey);
};
