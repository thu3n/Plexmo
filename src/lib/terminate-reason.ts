/** Shown to the viewer by Plex when no custom message is given. */
export const DEFAULT_TERMINATE_REASON = "Stopped by the server owner";
export const TERMINATE_REASON_MAX_LENGTH = 200;

// Control characters (incl. newlines/tabs) — the message is one line on the
// viewer's screen and in the Discord embed.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]+/g;

/** Untrusted request input → a single trimmed line, capped; default when empty or not a string. */
export function normalizeTerminateReason(raw: unknown): string {
    if (typeof raw !== "string") return DEFAULT_TERMINATE_REASON;
    const cleaned = raw.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim().slice(0, TERMINATE_REASON_MAX_LENGTH);
    return cleaned || DEFAULT_TERMINATE_REASON;
}
