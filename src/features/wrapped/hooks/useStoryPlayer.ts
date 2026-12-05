"use client";

import { useCallback, useState } from "react";
import { FINAL_BEAT } from "../components/story/story-context";
import { usePageHidden } from "./useEnvironmentFlags";
import { useStoryTimeline } from "./useStoryTimeline";

export type SlideSchedule = {
    /** When each beat after the first starts (ms from slide open). */
    beats: readonly number[];
    duration: number;
    /** False for slides that wait for the viewer (the summary). */
    autoAdvance: boolean;
};

/**
 * Story state machine: which slide, which beat of its reveal, and whether
 * the clock runs. The clock stops for an explicit pause, a press-and-hold, a
 * hidden tab or an in-slide dialog (`setHold`); reduced motion never starts
 * it and shows every slide fully revealed.
 */
export function useStoryPlayer({
    count,
    scheduleAt,
    reducedMotion,
    onEnd,
}: {
    count: number;
    scheduleAt: (index: number) => SlideSchedule;
    reducedMotion: boolean;
    onEnd?: () => void;
}) {
    const [rawIndex, setIndex] = useState(0);
    const [rawBeat, setBeat] = useState(0);
    const [generation, setGeneration] = useState(0);
    const [paused, setPaused] = useState(false);
    const [held, setHeld] = useState(false);
    const [holds, setHolds] = useState<ReadonlySet<string>>(() => new Set());
    const tabHidden = usePageHidden();

    // Lazy cards can drop out under us; stay on a real slide.
    const index = Math.max(0, Math.min(rawIndex, count - 1));
    const schedule = scheduleAt(index);
    const lastBeat = schedule.beats.length;
    const beat = reducedMotion ? FINAL_BEAT : rawBeat;
    const blocked = holds.size > 0;
    const running = !reducedMotion && schedule.autoAdvance && !paused && !held && !tabHidden && !blocked;

    const show = useCallback((target: number, startBeat: number) => {
        setIndex(target);
        setBeat(startBeat);
        setPaused(false);
        setGeneration((g) => g + 1);
    }, []);

    const next = useCallback(() => {
        if (index < count - 1) show(index + 1, 0);
        else onEnd?.();
    }, [count, index, onEnd, show]);

    // Going back shows the earlier slide already revealed; on the first slide, replay it.
    const prev = useCallback(() => (index > 0 ? show(index - 1, FINAL_BEAT) : show(0, 0)), [index, show]);

    /** Tap / → : finish this slide's reveal first, then move on. */
    const forward = useCallback(() => {
        if (beat < lastBeat) setBeat(beat + 1);
        else next();
    }, [beat, lastBeat, next]);

    const restart = useCallback(() => show(0, 0), [show]);
    const togglePause = useCallback(() => setPaused((p) => !p), []);

    const setHold = useCallback((id: string, on: boolean) => {
        setHolds((prevHolds) => {
            if (prevHolds.has(id) === on) return prevHolds;
            const nextHolds = new Set(prevHolds);
            if (on) nextHolds.add(id);
            else nextHolds.delete(id);
            return nextHolds;
        });
    }, []);

    useStoryTimeline({
        resetKey: generation,
        beats: schedule.beats,
        duration: schedule.duration,
        running,
        onBeat: (b) => setBeat((p) => Math.max(p, b)),
        onEnd: next,
    });

    return { index, beat, generation, paused, running, blocked, schedule, next, prev, forward, restart, togglePause, setHeld, setHold };
}
