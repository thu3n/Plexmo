import { describe, expect, it } from "vitest";
import { describeDeliveredQuality, formatDeliveredMbps } from "@/lib/plex/quality-label";
import { formatVideoRes } from "@/features/history/components/HistoryHelpers";

describe("describeDeliveredQuality", () => {
    it("states the real target, not a bitrate-bucketed preset (live: 480p at 1.9 Mbps read '2 Mbps 720p')", () => {
        expect(describeDeliveredQuality("480p", "1892")).toBe("480p · 1.9 Mbps");
        expect(describeDeliveredQuality("1080p", 20256)).toBe("1080p · 20.3 Mbps");
    });

    it("degrades gracefully when a part is unknown", () => {
        expect(describeDeliveredQuality("", "3493")).toBe("3.5 Mbps");
        expect(describeDeliveredQuality("720p", undefined)).toBe("720p");
        expect(describeDeliveredQuality(undefined, "0")).toBeUndefined();
    });

    it("formats kbps as Mbps with one decimal", () => {
        expect(formatDeliveredMbps("3547")).toBe("3.5 Mbps");
        expect(formatDeliveredMbps("abc")).toBeUndefined();
    });
});

describe("formatVideoRes", () => {
    it("leaves Plex's 4K/SD labels readable instead of '4kp'/'SDp'", () => {
        expect(formatVideoRes("4k")).toBe("4K");
        expect(formatVideoRes("SD")).toBe("SD");
        expect(formatVideoRes("1080")).toBe("1080p");
        expect(formatVideoRes("720p")).toBe("720p");
    });
});
