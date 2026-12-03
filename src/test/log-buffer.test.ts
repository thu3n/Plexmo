import { beforeEach, describe, expect, it } from "vitest";
import { clearLogBuffer, getRecentLogs, recordLog, redactSecrets } from "@/lib/log-buffer";

beforeEach(() => clearLogBuffer());

describe("log buffer", () => {
    it("masks Plex tokens, bearer tokens and Discord webhook secrets", () => {
        expect(redactSecrets("GET http://plex:32400/status?X-Plex-Token=abc123&x=1")).toBe(
            "GET http://plex:32400/status?X-Plex-Token=[redacted]&x=1"
        );
        expect(redactSecrets("Authorization: Bearer eyJhbGciOi.payload.sig")).toBe("Authorization: Bearer [redacted]");
        expect(redactSecrets("https://discord.com/api/webhooks/123456/AbC-dEf_9")).toBe(
            "https://discord.com/api/webhooks/123456/[redacted]"
        );
        expect(redactSecrets('{"token":"s3cret","name":"Plex"}')).toBe('{"token":"[redacted]","name":"Plex"}');
        expect(redactSecrets(`{ 'X-Plex-Token': 'abc123', Accept: 'json' }`)).toBe(`{ 'X-Plex-Token': '[redacted]', Accept: 'json' }`);
        expect(redactSecrets(`{ plexToken: 'abc', access_token: "def" }`)).toBe(`{ plexToken: '[redacted]', access_token: "[redacted]" }`);
    });

    it("stores formatted args without Logger's duplicate prefix", () => {
        recordLog("info", ["[2026-12-03T14:00:00.000Z] [INFO] [Cron] tick %d", 5]);
        expect(getRecentLogs()[0]).toMatchObject({ level: "info", text: "[Cron] tick 5" });
    });

    it("returns newest first, filtered by minimum level and limit", () => {
        recordLog("info", ["a"]);
        recordLog("warn", ["b"]);
        recordLog("error", ["c"]);
        recordLog("debug", ["d"]);

        expect(getRecentLogs().map((l) => l.text)).toEqual(["d", "c", "b", "a"]);
        expect(getRecentLogs({ minLevel: "warn" }).map((l) => l.text)).toEqual(["c", "b"]);
        expect(getRecentLogs({ limit: 2 }).map((l) => l.text)).toEqual(["d", "c"]);
    });

    it("keeps only the most recent lines", () => {
        for (let i = 0; i < 1100; i++) recordLog("info", [`line ${i}`]);
        const lines = getRecentLogs();
        expect(lines).toHaveLength(1000);
        expect(lines[0].text).toBe("line 1099");
        expect(lines.at(-1)?.text).toBe("line 100");
    });
});
