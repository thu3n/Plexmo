import { describe, expect, it } from "vitest";
import { STALL_WINDOW_SECONDS, advanceStallWindow, stalledSecondsOf } from "@/lib/history/stall-window";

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

describe("advanceStallWindow", () => {
    const base = { state: "playing", previousState: "playing", viewOffset: 100_000 };

    it("keeps the baseline until the window is long enough", () => {
        const step = advanceStallWindow({ ...base, window: { offset: 100_000, at: 0 }, now: (STALL_WINDOW_SECONDS - 1) * 1000 });
        expect(step).toEqual({ window: { offset: 100_000, at: 0 }, stalledSeconds: null });
    });

    it("judges and resets a full window", () => {
        const now = 60_000;
        const step = advanceStallWindow({ ...base, window: { offset: 100_000, at: 0 }, now });
        expect(step).toEqual({ window: { offset: 100_000, at: now }, stalledSeconds: 60 });
    });

    it("restarts on pause and on resume", () => {
        expect(advanceStallWindow({ ...base, state: "paused", window: { offset: 1, at: 0 }, now: 5_000 }))
            .toEqual({ window: { offset: 100_000, at: 5_000 }, stalledSeconds: 0 });
        expect(advanceStallWindow({ ...base, previousState: "paused", window: { offset: 1, at: 0 }, now: 90_000 }))
            .toEqual({ window: { offset: 100_000, at: 90_000 }, stalledSeconds: 0 });
    });
});
