import { format } from "node:util";

/**
 * In-memory ring buffer of recent server log lines, for Settings → Jobs →
 * Recent logs. Self-hosters on Unraid & co. often cannot reach `docker logs`
 * easily, and an issue report needs the lines around a failure.
 *
 * Captures console.* (most of the codebase logs through it directly, Logger
 * included). Lives on globalThis so the instrumentation bundle that installs
 * the capture and the API route bundle that reads it share one buffer.
 * Secrets are redacted on the way in — the buffer is served over HTTP.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogLine = {
    seq: number;
    at: number;
    level: LogLevel;
    text: string;
};

const CAPACITY = 1000;
const MAX_LINE_CHARS = 4000;

const LEVEL_RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

type BufferState = { lines: LogLine[]; seq: number; installed: boolean };
type BufferGlobal = typeof globalThis & { __plexmo_log_buffer?: BufferState };
const bufferGlobal = globalThis as BufferGlobal;
const state = (bufferGlobal.__plexmo_log_buffer ??= { lines: [], seq: 0, installed: false });

// Logger already prefixes "[iso] [LEVEL] "; the buffer stores time and level
// separately, so drop the duplicate.
const LOGGER_PREFIX = /^\[\d{4}-\d{2}-\d{2}T[^\]]+\] \[(?:DEBUG|INFO|WARN|ERROR)\] /;

const SECRET_PATTERNS: [RegExp, string][] = [
    // Query string, header line, and inspected/JSON object forms ('X-Plex-Token': 'abc').
    [/(X-Plex-Token['"]?\s*[=:]\s*['"]?)[^&\s"',}]+/gi, "$1[redacted]"],
    [/([?&](?:token|apikey|api_key)=)[^&\s"']+/gi, "$1[redacted]"],
    [/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/g, "$1[redacted]"],
    [/(discord(?:app)?\.com\/api\/webhooks\/\d+\/)[\w-]+/gi, "$1[redacted]"],
    [/(["']?(?:token|plexToken|accessToken|access_token|authToken|auth_token|jwt|secret|password)["']?\s*:\s*["'])[^"']+/gi, "$1[redacted]"],
];

export const redactSecrets = (text: string): string =>
    SECRET_PATTERNS.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);

export const recordLog = (level: LogLevel, args: unknown[], now: number = Date.now()): void => {
    let text = redactSecrets(format(...args)).replace(LOGGER_PREFIX, "");
    if (text.length > MAX_LINE_CHARS) text = `${text.slice(0, MAX_LINE_CHARS)}… [truncated]`;
    state.lines.push({ seq: ++state.seq, at: now, level, text });
    if (state.lines.length > CAPACITY) state.lines.splice(0, state.lines.length - CAPACITY);
};

const CONSOLE_LEVELS: [keyof Pick<Console, "debug" | "log" | "info" | "warn" | "error">, LogLevel][] = [
    ["debug", "debug"],
    ["log", "info"],
    ["info", "info"],
    ["warn", "warn"],
    ["error", "error"],
];

/** Tee console.* into the buffer. Idempotent across HMR and repeated register() calls. */
export const installConsoleCapture = (): void => {
    if (state.installed) return;
    state.installed = true;
    for (const [method, level] of CONSOLE_LEVELS) {
        const original = console[method].bind(console);
        console[method] = (...args: unknown[]) => {
            original(...args);
            try {
                recordLog(level, args);
            } catch {
                // Never let log capture break the caller.
            }
        };
    }
};

export type LogQuery = { minLevel?: LogLevel; limit?: number };

/** Newest first, at or above `minLevel`. */
export const getRecentLogs = ({ minLevel = "debug", limit = CAPACITY }: LogQuery = {}): LogLine[] => {
    const floor = LEVEL_RANK[minLevel];
    const out: LogLine[] = [];
    for (let i = state.lines.length - 1; i >= 0 && out.length < limit; i--) {
        if (LEVEL_RANK[state.lines[i].level] >= floor) out.push(state.lines[i]);
    }
    return out;
};

export const isLogLevel = (value: unknown): value is LogLevel =>
    typeof value === "string" && Object.prototype.hasOwnProperty.call(LEVEL_RANK, value);

/** Test hook. */
export const clearLogBuffer = (): void => {
    state.lines = [];
};
