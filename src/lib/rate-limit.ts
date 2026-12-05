/**
 * In-memory fixed-window limiter. Plexmo runs as a single Node process, so a
 * module-level map is an honest fit. The per-key map is bounded so a spray of
 * spoofed keys cannot grow memory; when it is full of live windows the
 * per-key check fails OPEN (an attacker filling the table must not lock out
 * legitimate users) — the optional global cap is the backstop for that case.
 */

export type FixedWindowLimiterOptions = {
    windowMs: number;
    maxPerKey: number;
    /** Total requests per window across all keys; unlimited when omitted. */
    maxGlobal?: number;
    maxTrackedKeys?: number;
};

export type FixedWindowLimiter = {
    allow(key: string, now?: number): boolean;
    reset(): void;
};

const DEFAULT_MAX_TRACKED_KEYS = 1000;

type Window = { count: number; resetAt: number };

export function createFixedWindowLimiter(options: FixedWindowLimiterOptions): FixedWindowLimiter {
    const { windowMs, maxPerKey, maxGlobal } = options;
    const maxTrackedKeys = options.maxTrackedKeys ?? DEFAULT_MAX_TRACKED_KEYS;
    const windows = new Map<string, Window>();
    let global: Window = { count: 0, resetAt: 0 };

    const allowGlobal = (now: number): boolean => {
        if (maxGlobal === undefined) return true;
        if (global.resetAt <= now) global = { count: 0, resetAt: now + windowMs };
        global.count += 1;
        return global.count <= maxGlobal;
    };

    const allowKey = (key: string, now: number): boolean => {
        const current = windows.get(key);
        if (current && current.resetAt > now) {
            current.count += 1;
            return current.count <= maxPerKey;
        }
        if (!current && windows.size >= maxTrackedKeys) {
            for (const [k, w] of windows) {
                if (w.resetAt <= now) windows.delete(k);
            }
            if (windows.size >= maxTrackedKeys) return true;
        }
        windows.set(key, { count: 1, resetAt: now + windowMs });
        return true;
    };

    return {
        allow(key: string, now: number = Date.now()): boolean {
            // Both counters advance on every call so a key cannot dodge the
            // global window by being rejected first, and vice versa.
            const globalOk = allowGlobal(now);
            const keyOk = allowKey(key, now);
            return globalOk && keyOk;
        },
        reset(): void {
            windows.clear();
            global = { count: 0, resetAt: 0 };
        },
    };
}
