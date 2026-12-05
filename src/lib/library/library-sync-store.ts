import { db } from "../db";

/**
 * Prepared statements of the library inventory sync (library-sync.ts).
 * plexUpdatedAt is Plex's own last-change time for the item; the people
 * enrichment re-fetches credits when it moves past peopleFetchedFor.
 */

export const upsertSection = db.prepare(`
  INSERT INTO library_sections (serverId, sectionKey, title, type, itemCount, updatedAt)
  VALUES (@serverId, @sectionKey, @title, @type, @itemCount, @updatedAt)
  ON CONFLICT(serverId, sectionKey) DO UPDATE SET
    title = excluded.title,
    type = excluded.type,
    itemCount = excluded.itemCount,
    updatedAt = excluded.updatedAt
`);

export const upsertItem = db.prepare(`
  INSERT INTO library_items (
    serverId, ratingKey, sectionKey, mediaId, type, title, year, addedAt, fileSize, duration, thumb, plexUpdatedAt, syncedAt
  ) VALUES (
    @serverId, @ratingKey, @sectionKey, @mediaId,
    @type, @title, @year, @addedAt, @fileSize, @duration, @thumb, @plexUpdatedAt, @syncedAt
  )
  ON CONFLICT(serverId, ratingKey) DO UPDATE SET
    sectionKey = excluded.sectionKey,
    mediaId = COALESCE(excluded.mediaId, library_items.mediaId),
    type = excluded.type,
    title = excluded.title,
    year = excluded.year,
    addedAt = excluded.addedAt,
    fileSize = excluded.fileSize,
    duration = excluded.duration,
    thumb = excluded.thumb,
    plexUpdatedAt = excluded.plexUpdatedAt,
    syncedAt = excluded.syncedAt
`);

export const deleteVanished = db.prepare(`
  DELETE FROM library_items WHERE serverId = ? AND sectionKey = ? AND syncedAt < ?
`);

export const deleteVanishedSections = db.prepare(`
  DELETE FROM library_sections
  WHERE serverId = ? AND sectionKey NOT IN (SELECT DISTINCT sectionKey FROM library_items WHERE serverId = ?)
`);

export const deleteOrphanedEpisodes = db.prepare(`
  DELETE FROM library_episodes
  WHERE serverId = ? AND sectionKey NOT IN (SELECT sectionKey FROM library_sections WHERE serverId = ?)
`);
