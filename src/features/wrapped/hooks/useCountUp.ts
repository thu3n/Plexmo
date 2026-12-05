"use client";

import { useEffect, useState } from "react";

/** Ease-out cubic: fast start, gentle landing — the count "settles" on its value. */
export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/**
 * 0 → 1 progress over `durationMs` once `run` turns true, driven by
 * requestAnimationFrame. Disabled (`enabled` false) it is always 1, so the
 * final value shows with no motion.
 */
export function useCountUp(enabled: boolean, run: boolean, durationMs: number): number {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        if (!enabled || !run) return;
        let frame = 0;
        let start: number | null = null;
        const step = (now: number) => {
            start ??= now;
            const t = Math.min(1, (now - start) / durationMs);
            setProgress(easeOutCubic(t));
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [enabled, run, durationMs]);

    if (!enabled) return 1;
    return run ? progress : 0;
}
