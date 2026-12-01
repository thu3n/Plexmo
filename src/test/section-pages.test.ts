import { describe, it, expect, beforeEach, vi } from "vitest";

const plexFetchMock = vi.fn();
vi.mock("@/lib/plex/plex-client", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/plex/plex-client")>();
    return { ...actual, plexFetch: (...args: unknown[]) => plexFetchMock(...args) };
});

import { fetchSectionPages } from "@/lib/library/section-pages";

const SERVER = { name: "Alpha", baseUrl: "http://alpha.local:32400", token: "token-a" };

beforeEach(() => plexFetchMock.mockReset());

// Issue #7: a 15k-movie section fetched in one request timed out.
describe("fetchSectionPages", () => {
    it("pages a large movie section instead of one unbounded request", async () => {
        plexFetchMock
            .mockResolvedValueOnce({ MediaContainer: { size: 2, totalSize: 3, Video: [{ ratingKey: "1" }, { ratingKey: "2" }] } })
            .mockResolvedValueOnce({ MediaContainer: { size: 1, totalSize: 3, Video: { ratingKey: "3" } } });

        const rows = await fetchSectionPages(SERVER, "1", { includeGuids: 1 }, 2);

        expect(rows.map((r) => r.ratingKey)).toEqual(["1", "2", "3"]);
        expect(plexFetchMock).toHaveBeenCalledTimes(2);
        expect(plexFetchMock.mock.calls[0][0]).toBe("/library/sections/1/all");
        expect(plexFetchMock.mock.calls[0][1]).toEqual({
            includeGuids: 1, "X-Plex-Container-Start": 0, "X-Plex-Container-Size": 2,
        });
        expect(plexFetchMock.mock.calls[1][1]).toMatchObject({ "X-Plex-Container-Start": 2 });
    });

    it("collects shows (Directory) and stops on an empty page despite a lying totalSize", async () => {
        plexFetchMock
            .mockResolvedValueOnce({ MediaContainer: { totalSize: 99, Directory: [{ ratingKey: "s1" }] } })
            .mockResolvedValueOnce({ MediaContainer: { totalSize: 99 } });

        const rows = await fetchSectionPages(SERVER, "2", {}, 1);

        expect(rows.map((r) => r.ratingKey)).toEqual(["s1"]);
        expect(plexFetchMock).toHaveBeenCalledTimes(2);
    });
});
