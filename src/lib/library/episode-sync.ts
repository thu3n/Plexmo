import { db } from "../db";
import type { PlexServerConfig } from "../plex/plex-types";
import { fetchSectionPages } from "./section-pages";

/**
 * Per-episode inventory for show sections. Feeds exact unique-episode counts:
 * within one section every row is unique; across servers episodes dedupe on
 * the top-level guid (plex://episode/… is globally stable across servers).
 */

/** Rows per page — sections can hold 30k+ episodes; lower if slow-WAN servers time out. */
const EPISODE_PAGE_SIZE = 2000;
/** Plex metadata type id for episode leaf listings on /library/sections/{key}/all. */
const PLEX_TYPE_EPISODE = 4;

type EpisodeRow = { ratingKey: string; guid: string | null };

const insertEpisode = db.prepare(`
  INSERT INTO library_episodes (serverId, ratingKey, sectionKey, guid)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(serverId, ratingKey) DO UPDATE SET
    sectionKey = excluded.sectionKey,
    guid = excluded.guid
`);

const deleteSectionEpisodes = db.prepare(`
  DELETE FROM library_episodes WHERE serverId = ? AND sectionKey = ?
`);

// Fetch-all-then-swap: the section's rows are only replaced once every page
// arrived, so a mid-flight network failure leaves the previous inventory intact.
const replaceSectionEpisodes = db.transaction(
  (serverId: string, sectionKey: string, episodes: EpisodeRow[]) => {
    deleteSectionEpisodes.run(serverId, sectionKey);
    for (const episode of episodes) {
      insertEpisode.run(serverId, episode.ratingKey, sectionKey, episode.guid);
    }
  }
);

/** Enumerate every episode of a show section (paginated) into library_episodes. */
export const syncSectionEpisodes = async (
  server: PlexServerConfig & { id: string },
  sectionKey: string
): Promise<number> => {
  const rows = await fetchSectionPages(server, sectionKey, { type: PLEX_TYPE_EPISODE }, EPISODE_PAGE_SIZE);
  const episodes: EpisodeRow[] = rows
    .filter((v) => v.ratingKey)
    .map((v) => ({
      ratingKey: String(v.ratingKey),
      guid: typeof v.guid === "string" ? v.guid : null,
    }));

  replaceSectionEpisodes(server.id, sectionKey, episodes);
  return episodes.length;
};
