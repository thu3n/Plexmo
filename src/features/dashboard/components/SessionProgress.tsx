"use client";

import { useEffect, useState } from "react";
import { formatPlaybackTimes } from "../utils/sessionFacts";
import { useTimeFormat } from "@/lib/time-format-preference";

const TICK_MS = 1000;

/**
 * Owns the per-second playback ticker. Extracted from SessionCard so the 1s
 * tick re-renders only these few nodes instead of the whole card — on iOS
 * WebKit a full-card re-render invalidated the card's backdrop-filter layers
 * every second, which was the core of the dashboard render lag.
 */
function useLiveOffset(viewOffset: number, duration: number, state: string): number {
    const [currentOffset, setCurrentOffset] = useState(viewOffset);
    const [syncedOffset, setSyncedOffset] = useState(viewOffset);

    // Resync to a fresh server offset during render rather than in an effect,
    // so the ticker never paints one stale frame before snapping.
    if (viewOffset !== syncedOffset) {
        setSyncedOffset(viewOffset);
        setCurrentOffset(viewOffset);
    }

    useEffect(() => {
        if (state !== "playing") return;
        const interval = setInterval(() => {
            setCurrentOffset((prev) => Math.min(prev + TICK_MS, duration));
        }, TICK_MS);
        return () => clearInterval(interval);
    }, [state, duration]);

    return currentOffset;
}

/** Proportional progress line; caller supplies positioning + height classes. */
export function SessionProgressBar({
    viewOffset,
    duration,
    state,
    color,
    className = "",
}: {
    viewOffset: number;
    duration: number;
    state: string;
    color: string;
    className?: string;
}) {
    const currentOffset = useLiveOffset(viewOffset, duration, state);
    const percent = duration > 0 ? Math.min(100, (currentOffset / duration) * 100) : 0;
    return (
        <div
            role="progressbar"
            aria-label="Playback progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            className={`w-full bg-white/5 overflow-hidden ${className}`}
        >
            <div
                className="absolute top-0 left-0 h-full transition-[width] duration-1000 ease-linear"
                style={{ width: `${percent}%`, backgroundColor: color }}
            />
        </div>
    );
}

const PAUSE_TICK_MS = 30_000;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;

const formatPausedFor = (ms: number): string => {
    const minutes = Math.max(0, Math.floor(ms / MS_PER_MINUTE));
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    return hours > 0 ? `${hours}h ${minutes % MINUTES_PER_HOUR}m` : `${minutes}m`;
};

/**
 * How long a paused session has sat (as a kill-paused rule measures it) and,
 * when an enforcing rule applies, the countdown to the rule stopping it.
 */
export function SessionPausedFor({ pausedSince, stopAfterMinutes }: { pausedSince: number; stopAfterMinutes?: number }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), PAUSE_TICK_MS);
        return () => clearInterval(interval);
    }, []);
    const pausedMs = now - pausedSince;
    const label = formatPausedFor(pausedMs);
    if (stopAfterMinutes === undefined) {
        return (
            <span className="whitespace-nowrap tabular-nums" title={`Paused for ${label}`}>
                {label}
            </span>
        );
    }
    // Rounded up so "in 1m" shows until the rule's limit is actually reached.
    const remainingMs = stopAfterMinutes * MS_PER_MINUTE - pausedMs;
    const remaining = formatPausedFor(Math.ceil(remainingMs / MS_PER_MINUTE) * MS_PER_MINUTE);
    const limitLabel = formatPausedFor(stopAfterMinutes * MS_PER_MINUTE);
    return (
        <span className="flex flex-col leading-tight tabular-nums" title={`Paused for ${label} — a pause rule stops it after ${limitLabel}`}>
            <span className="whitespace-nowrap">{label}</span>
            <span className="whitespace-nowrap text-[9px] font-semibold text-rose-300">
                {remainingMs > 0 ? (
                    <>
                        <span className="@max-[21rem]:hidden">Stops </span>in {remaining}
                    </>
                ) : (
                    "Stopping…"
                )}
            </span>
        </span>
    );
}

/** "elapsed / total" footer text, ticking in step with the bar. */
export function SessionElapsedTime({
    viewOffset,
    duration,
    state,
}: {
    viewOffset: number;
    duration: number;
    state: string;
}) {
    const currentOffset = useLiveOffset(viewOffset, duration, state);
    const [timeFormat] = useTimeFormat();
    // Figure-space padding + tabular digits keep the width fixed as it ticks.
    return (
        <span className="whitespace-pre tabular-nums text-white/70">
            {formatPlaybackTimes(currentOffset, duration, timeFormat)}
        </span>
    );
}
