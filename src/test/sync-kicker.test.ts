import { describe, expect, it } from "vitest";
import { createSyncKicker } from "@/lib/sync-kicker";

function fakeTimers() {
    let now = 0;
    const queue: { at: number; fn: () => void; id: number }[] = [];
    let nextId = 1;
    return {
        timers: {
            now: () => now,
            setTimeout: (fn: () => void, ms: number) => {
                const id = nextId++;
                queue.push({ at: now + ms, fn, id });
                return id;
            },
            clearTimeout: (id: unknown) => {
                const i = queue.findIndex((t) => t.id === id);
                if (i >= 0) queue.splice(i, 1);
            },
        },
        advance(ms: number) {
            now += ms;
            for (const t of queue.filter((q) => q.at <= now)) {
                queue.splice(queue.indexOf(t), 1);
                t.fn();
            }
        },
    };
}

describe("createSyncKicker", () => {
    it("runs immediately when idle", () => {
        const clock = fakeTimers();
        let runs = 0;
        createSyncKicker(() => runs++, 2000, clock.timers).kick();
        expect(runs).toBe(1);
    });

    it("never drops the last event of a burst inside the cooldown (the lost-stop bug)", () => {
        const clock = fakeTimers();
        let runs = 0;
        const kicker = createSyncKicker(() => runs++, 2000, clock.timers);
        kicker.kick(); // play event -> immediate sync
        clock.advance(500);
        kicker.kick(); // stop event during cooldown -> must not be lost
        clock.advance(300);
        kicker.kick(); // more burst noise -> coalesced into the same trailing run
        expect(runs).toBe(1);
        clock.advance(1200);
        expect(runs).toBe(2);
        clock.advance(10_000);
        expect(runs).toBe(2);
    });

    it("cancel drops a pending trailing run", () => {
        const clock = fakeTimers();
        let runs = 0;
        const kicker = createSyncKicker(() => runs++, 2000, clock.timers);
        kicker.kick();
        kicker.kick();
        kicker.cancel();
        clock.advance(5000);
        expect(runs).toBe(1);
    });
});
