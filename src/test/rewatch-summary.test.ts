import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { db } from "@/lib/db";
import { getRewatchSummary } from "@/lib/history/rewatch";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 2, 2, 12);
let n = 0;
const play = (serverId: string, userId: string, mediaId: number, startTime: number, percent: number | null, duration = 3600) =>
    db.prepare(
        `INSERT INTO activity_history (id, serverId, userId, user, title, ratingKey, startTime, stopTime, duration, mediaId, percent_complete)
         VALUES (?, ?, ?, 'u', 't', '1', ?, ?, ?, ?, ?)`,
    ).run(`r${++n}`, serverId, userId, startTime, startTime + duration * 1000, duration, mediaId, percent);

describe("getRewatchSummary", () => {
    play("srv-a", "acc-1", 7, T0, 95);
    play("srv-a", "acc-1", 7, T0 + 3_600_000, 40); // same day: counted once
    play("srv-b", "acc-1", 7, T0 + 10 * DAY, 90); // other server, same mediaId
    play("srv-a", "acc-1", 7, T0 + 20 * DAY, 5, 120); // abandoned: not a play
    play("srv-a", "acc-2", 7, T0, 100); // another user
    play("srv-a", "acc-1", 8, T0, 100); // another item

    it("counts qualified plays once per day across servers", () => {
        expect(getRewatchSummary({ userId: "acc-1", mediaId: 7 })).toEqual({ plays: 2, firstAt: T0, lastAt: T0 + 10 * DAY });
    });

    it("respects viewer server scope", () => {
        expect(getRewatchSummary({ userId: "acc-1", mediaId: 7, allowedServerIds: ["srv-a"] }).plays).toBe(1);
    });

    it("is zero for nothing watched", () => {
        expect(getRewatchSummary({ userId: "acc-9", mediaId: 7 })).toEqual({ plays: 0, firstAt: null, lastAt: null });
    });
});
