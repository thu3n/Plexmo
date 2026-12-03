import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { stalledSecondsOf } from "@/lib/history/session-sync";

describe("stalledSecondsOf", () => {
    it("counts a frozen position as stalled whether Plex says buffering or playing", () => {
        expect(stalledSecondsOf("buffering", "playing", 60, 895_000, 895_000)).toBe(60);
        expect(stalledSecondsOf("playing", "buffering", 60, 895_000, 895_000)).toBe(60);
    });

    it("ignores the normal lag of a healthy stream", () => {
        // Client last reported 10s before the poll: 50s progress in 60s.
        expect(stalledSecondsOf("playing", "playing", 60, 150_000, 100_000)).toBe(0);
    });

    it("counts only the uncovered part of a mostly-stalled interval", () => {
        expect(stalledSecondsOf("buffering", "playing", 60, 110_000, 100_000)).toBe(50);
    });

    it("leaves pause transitions to the pause counter", () => {
        expect(stalledSecondsOf("paused", "playing", 60, 100_000, 100_000)).toBe(0);
        expect(stalledSecondsOf("playing", "paused", 60, 100_000, 100_000)).toBe(0);
    });

    it("does not treat a backward seek as a stall", () => {
        expect(stalledSecondsOf("playing", "playing", 60, 10_000, 900_000)).toBe(0);
    });

    it("falls back to the buffering state when the position is unknown", () => {
        expect(stalledSecondsOf("buffering", "playing", 60, null, 100_000)).toBe(60);
        expect(stalledSecondsOf("playing", "playing", 60, null, null)).toBe(0);
    });
});
