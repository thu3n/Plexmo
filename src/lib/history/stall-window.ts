/**
 * Stall accounting: how much of a session's wall time was frozen playback
 * (buffering, or a client stuck while Plex still says "playing"), which is
 * not watch time. Pure — session sync feeds it stored state and persists the
 * result.
 */

/** A window whose position advanced less than this share of wall time is a stall. */
const STALL_PROGRESS_RATIO = 0.5;
/**
 * Minimum measuring window. Sync also runs on Plex WebSocket events (2s
 * throttle), but a client refreshes its position only every ~10s — judging a
 * few-second gap would read a healthy stream as frozen. The baseline position
 * is kept until a window this long has passed, then compared and reset.
 */
export const STALL_WINDOW_SECONDS = 45;

/**
 * Seconds of a measuring window that were stalled. The position is the ground
 * truth: wall time it did not cover is stall time. Small shortfalls are
 * ignored (clients report their position every ~10s, so a healthy stream lags
 * a window a little). Windows that end or start paused belong to the pause
 * counter; a backward seek is not a stall.
 */
export const stalledSecondsOf = (
    state: string | undefined,
    previousState: string | null,
    elapsedSeconds: number,
    viewOffset: number | null,
    lastViewOffset: number | null
): number => {
    if (elapsedSeconds <= 0 || state === "paused" || previousState === "paused") return 0;
    if (viewOffset === null || lastViewOffset === null) {
        return state === "buffering" ? elapsedSeconds : 0;
    }
    const progressSeconds = (viewOffset - lastViewOffset) / 1000;
    if (progressSeconds < 0) return 0;
    if (progressSeconds >= elapsedSeconds * STALL_PROGRESS_RATIO) return 0;
    return Math.round(elapsedSeconds - progressSeconds);
};

export type StallWindow = { offset: number | null; at: number };

export type StallStep = {
    window: StallWindow;
    /** Stall seconds found by an evaluated window; null when no window closed this step. */
    stalledSeconds: number | null;
};

/**
 * Advance one session's measuring window by one sync. Pauses and resumes
 * restart it (that time is the pause counter's); otherwise the window is only
 * judged — and reset — once it spans STALL_WINDOW_SECONDS.
 */
export const advanceStallWindow = (input: {
    window: StallWindow;
    state: string | undefined;
    previousState: string | null;
    viewOffset: number | null;
    now: number;
}): StallStep => {
    const { window, state, previousState, viewOffset, now } = input;
    const restarted: StallWindow = { offset: viewOffset, at: now };
    if (state === "paused" || previousState === "paused") return { window: restarted, stalledSeconds: 0 };

    const windowSeconds = Math.round((now - window.at) / 1000);
    if (windowSeconds < STALL_WINDOW_SECONDS) return { window, stalledSeconds: null };
    return {
        window: restarted,
        stalledSeconds: stalledSecondsOf(state, previousState, windowSeconds, viewOffset, window.offset),
    };
};
