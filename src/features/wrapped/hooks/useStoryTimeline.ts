"use client";

import { useEffect, useRef } from "react";

/**
 * A pausable clock for one slide. Fires `onBeat(n)` at each `beats[n-1]` ms
 * and `onEnd` at `duration`, counting only time spent running: pausing keeps
 * the elapsed time and resuming schedules what is left. A new `resetKey`
 * starts the clock from zero.
 */
export function useStoryTimeline({
    resetKey,
    beats,
    duration,
    running,
    onBeat,
    onEnd,
}: {
    resetKey: number;
    beats: readonly number[];
    duration: number;
    running: boolean;
    onBeat: (beat: number) => void;
    onEnd: () => void;
}): void {
    const elapsedRef = useRef(0);
    const keyRef = useRef(resetKey);
    const handlers = useRef({ onBeat, onEnd });
    const schedule = beats.join(",");

    useEffect(() => {
        handlers.current = { onBeat, onEnd };
    });

    useEffect(() => {
        if (keyRef.current !== resetKey) {
            keyRef.current = resetKey;
            elapsedRef.current = 0;
        }
        if (!running) return;
        const startedAt = Date.now();
        const elapsed = elapsedRef.current;
        const events = [
            ...schedule.split(",").filter(Boolean).map((at, i) => ({ at: Number(at), fire: () => handlers.current.onBeat(i + 1) })),
            ...(Number.isFinite(duration) ? [{ at: duration, fire: () => handlers.current.onEnd() }] : []),
        ];
        const timers = events.filter((e) => e.at > elapsed).map((e) => setTimeout(e.fire, e.at - elapsed));
        return () => {
            timers.forEach(clearTimeout);
            elapsedRef.current = elapsed + (Date.now() - startedAt);
        };
    }, [resetKey, running, schedule, duration]);
}
