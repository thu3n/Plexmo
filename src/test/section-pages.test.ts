import { describe, it, expect, beforeEach, vi } from "vitest";

const plexFetchMock = vi.fn();
vi.mock("@/lib/plex/plex-client", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/plex/plex-client")>();
    return { ...actual, plexFetch: (...args: unknown[]) => plexFetchMock(...args) };
});

import { fetchSectionPages } from "@/lib/library/section-pages";
import { PlexTimeoutError } from "@/lib/plex/plex-client";

const SERVER = { name: "Alpha", baseUrl: "http://alpha.local:32400", token: "token-a" };

// Block body: a function returned from beforeEach runs as cleanup, and mockReset returns the mock.
beforeEach(() => {
    plexFetchMock.mockReset();
});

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

    it("halves the page size after a timeout and continues from the same offset", async () => {
        plexFetchMock
            .mockRejectedValueOnce(new PlexTimeoutError("slow"))
            .mockResolvedValueOnce({ MediaContainer: { totalSize: 2, Video: [{ ratingKey: "1" }, { ratingKey: "2" }] } });

        const rows = await fetchSectionPages(SERVER, "1", {}, 1000);

        expect(rows).toHaveLength(2);
        expect(plexFetchMock.mock.calls[1][1]).toMatchObject({
            "X-Plex-Container-Start": 0, "X-Plex-Container-Size": 500,
        });
    });

    it("gives up once the page size would drop below the floor", async () => {
        plexFetchMock.mockImplementation(async () => { throw new PlexTimeoutError("down"); });

        const error = await fetchSectionPages(SERVER, "1", {}, 400).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(PlexTimeoutError);
        // 400 -> 200 -> 100 -> (50 < floor) rethrow
        expect(plexFetchMock).toHaveBeenCalledTimes(3);
    });

    it("does not retry non-timeout errors", async () => {
        plexFetchMock.mockRejectedValueOnce(new Error("401 Unauthorized"));

        await expect(fetchSectionPages(SERVER, "1", {}, 1000)).rejects.toThrow("401");
        expect(plexFetchMock).toHaveBeenCalledTimes(1);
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
