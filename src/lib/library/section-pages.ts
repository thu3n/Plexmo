import { Logger } from "../logger";
import { plexFetch, toArray, PlexTimeoutError } from "../plex/plex-client";
import type { PlexMediaContainer, PlexMetadata, PlexServerConfig } from "../plex/plex-types";

/** Below this a timeout means the server is unreachable, not that pages are too big. */
const MIN_PAGE_SIZE = 100;

/**
 * Walk /library/sections/{key}/all page by page. One unpaginated request for a
 * large section (15k+ movies with includeGuids) outlives the HTTP timeout, so
 * every inventory listing goes through here. A page that times out is retried
 * at half the size, so slow servers still finish instead of failing the section.
 */
export const fetchSectionPages = async (
  server: PlexServerConfig,
  sectionKey: string,
  params: Record<string, string | number>,
  initialPageSize: number,
): Promise<PlexMetadata[]> => {
  const rows: PlexMetadata[] = [];
  let start = 0;
  let pageSize = initialPageSize;

  for (;;) {
    let xml: PlexMediaContainer;
    try {
      xml = (await plexFetch(
        `/library/sections/${sectionKey}/all`,
        { ...params, "X-Plex-Container-Start": start, "X-Plex-Container-Size": pageSize },
        server,
      )) as PlexMediaContainer;
    } catch (e) {
      const smaller = Math.floor(pageSize / 2);
      if (!(e instanceof PlexTimeoutError) || smaller < MIN_PAGE_SIZE) throw e;
      Logger.warn(`[LibrarySync] ${server.name}: section ${sectionKey} page timed out, retrying with ${smaller} items/page`);
      pageSize = smaller;
      continue;
    }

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
