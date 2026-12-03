import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { getStallingClients } from "@/lib/stats/server-quality-stalls";

const DAY = 24 * 3600 * 1000;
const NOW = new Date(2026, 11, 3, 12).getTime();
const SINCE = NOW - 30 * DAY;

let seq = 0;
const insert = (row: { player: string; buffer: number | null; play?: number; startTime?: number; importSource?: string }) => {
    db.prepare(
        `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration,
           pausedCounter, play_duration, bufferCounter, platform, player, importSource)
         VALUES (?, 'srv-a', 'u1', 'alice', 'T', '1', ?, ?, 1200, 0, ?, ?, 'Chromecast', ?, ?)`
    ).run(
        `s-${seq++}`, row.startTime ?? NOW - DAY, (row.startTime ?? NOW - DAY) + 1_200_000,
        row.play ?? 900, row.buffer, row.player, row.importSource ?? null
    );
};

beforeEach(() => {
    db.prepare("DELETE FROM activity_history").run();
});

describe("getStallingClients", () => {
    it("ranks clients by stall time with stalled-play counts and share", () => {
        insert({ player: "Plex Cast", buffer: 300 });
        insert({ player: "Plex Cast", buffer: 10 }); // under the stalled-play threshold
        insert({ player: "Plex Cast", buffer: null }); // pre-v20 row: counts as stall-free
        insert({ player: "Plex Web", buffer: 60 });
        insert({ player: "Plex HTPC", buffer: 0 });

        const clients = getStallingClients({ since: SINCE, until: NOW });
        expect(clients.map((c) => c.player)).toEqual(["Plex Cast", "Plex Web"]);
        expect(clients[0]).toMatchObject({ plays: 3, stalledPlays: 1, stallSeconds: 310 });
        // 310 stalled of 2700 watched + 310 stalled.
        expect(clients[0].share).toBe(10);
    });

    it("ignores imports and rows outside the window", () => {
        insert({ player: "Old", buffer: 500, startTime: NOW - 90 * DAY });
        insert({ player: "Imported", buffer: 500, importSource: "tautulli" });
        expect(getStallingClients({ since: SINCE, until: NOW })).toEqual([]);
    });
});
