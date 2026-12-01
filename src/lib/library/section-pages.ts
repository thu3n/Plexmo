import { plexFetch, toArray } from "../plex/plex-client";
import type { PlexMediaContainer, PlexMetadata, PlexServerConfig } from "../plex/plex-types";

/**
 * Walk /library/sections/{key}/all page by page. One unpaginated request for a
 * large section (15k+ movies with includeGuids) outlives the HTTP timeout, so
 * every inventory listing goes through here.
 */
export const fetchSectionPages = async (
  server: PlexServerConfig,
  sectionKey: string,
  params: Record<string, string | number>,
  pageSize: number,
): Promise<PlexMetadata[]> => {
  const rows: PlexMetadata[] = [];
  let start = 0;

  for (;;) {
    const xml = (await plexFetch(
      `/library/sections/${sectionKey}/all`,
      { ...params, "X-Plex-Container-Start": start, "X-Plex-Container-Size": pageSize },
      server,
    )) as PlexMediaContainer;

    const container = xml.MediaContainer ?? {};
    // Movies/episodes arrive as Video, shows as Directory.
    const page = [...toArray(container.Video), ...toArray(container.Directory)];
    rows.push(...page);

    // Empty page is the hard stop (guards against a lying totalSize).
    if (page.length === 0) break;
    const totalSize = Number(container.totalSize ?? container.size ?? 0);
    start += page.length;
    if (start >= totalSize) break;
  }

  return rows;
};
