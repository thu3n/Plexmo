import { afterEach, describe, expect, it } from "vitest";
import {
    STALE_SNAPSHOT_MS,
    deleteServerSnapshot,
    getServerSnapshot,
    markServerFailure,
    setServerSnapshot,
} from "@/lib/dashboard-cache";

const SNAPSHOT = {
    sessions: [],
    summary: { active: 1, directPlay: 1, directStream: 0, transcoding: 0, paused: 0, bandwidth: 0, serverName: "s" },
    updatedAt: new Date().toISOString(),
};

describe("dashboard cache on server failure", () => {
    afterEach(() => deleteServerSnapshot("srv"));

    it("keeps the snapshot through a single transient failure", () => {
        setServerSnapshot("srv", SNAPSHOT);
        const cachedAt = getServerSnapshot("srv")!.cachedAt;
        markServerFailure("srv", "timeout", cachedAt + 60_000);
        expect(getServerSnapshot("srv")).toBeDefined();
    });

    it("drops the snapshot once the server has been unreachable for two cron ticks (ghost cards)", () => {
        setServerSnapshot("srv", SNAPSHOT);
        const cachedAt = getServerSnapshot("srv")!.cachedAt;
        markServerFailure("srv", "timeout", cachedAt + STALE_SNAPSHOT_MS);
        expect(getServerSnapshot("srv")).toBeUndefined();
    });
});
