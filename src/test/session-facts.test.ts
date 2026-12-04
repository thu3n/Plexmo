import { describe, expect, it } from "vitest";
import type { PlexSession } from "@/lib/plex";
import { changedSourceParts, formatPlaybackTimes, networkInfo, qualityInfo, transcodeEngine, transcodeSpeed } from "@/features/dashboard/utils/sessionFacts";

// Shapes taken from live Plex sessions (identities removed).
const base = { id: "s:1", title: "t", user: "u", state: "playing", viewOffset: 0, duration: 0 } as unknown as PlexSession;
const directPlayLan = { ...base, decision: "direct play", videoDecision: "direct play", quality: "3.5 Mbps", deliveredBitrateKbps: 3547, originalBitrateKbps: 3547, location: "lan", local: true, secure: true, ip: "109.228.174.10" } as PlexSession;
const hwThrottled = { ...base, decision: "transcode", videoDecision: "transcode", quality: "1.9 Mbps", deliveredBitrateKbps: 1892, originalBitrateKbps: 6188, throttled: true, transcodeSpeed: 0, transcodeHwDecoding: "vaapi", transcodeHwEncoding: "vaapi", location: "wan", secure: true, ip: "94.234.78.1" } as PlexSession;
const upconverted = { ...base, decision: "transcode", videoDecision: "transcode", quality: "20.3 Mbps", deliveredBitrateKbps: 20256, originalBitrateKbps: 7371, throttled: true, transcodeSpeed: 0, transcodeHwDecoding: "vaapi", transcodeHwEncoding: "vaapi" } as PlexSession;

describe("transcodeEngine", () => {
    it("is null unless the video is transcoded", () => {
        expect(transcodeEngine(directPlayLan)).toBeNull();
        expect(transcodeEngine({ ...hwThrottled, videoDecision: "direct stream" })).toBeNull();
    });

    it("labels full hardware, software and mixed pipelines", () => {
        expect(transcodeEngine(hwThrottled)?.label).toBe("HW");
        expect(transcodeEngine({ ...hwThrottled, transcodeHwDecoding: undefined, transcodeHwEncoding: undefined })?.label).toBe("SW");
        expect(transcodeEngine({ ...hwThrottled, transcodeHwEncoding: undefined })?.label).toBe("HW→SW");
    });

    it("flags a requested-but-software encode as a fallback", () => {
        const engine = transcodeEngine({ ...hwThrottled, transcodeHwRequested: true, transcodeHwEncoding: undefined });
        expect(engine?.fellBack).toBe(true);
    });
});

describe("transcodeSpeed", () => {
    it("treats speed 0 while throttled as healthy buffering, never a warning", () => {
        expect(transcodeSpeed(hwThrottled)?.kind).toBe("buffered");
    });

    it("warns only for a playing, un-throttled transcode below realtime", () => {
        const slow = { ...hwThrottled, throttled: false, transcodeSpeed: 0.7 };
        expect(transcodeSpeed(slow)).toMatchObject({ kind: "slow", label: "0.7×" });
        expect(transcodeSpeed({ ...slow, state: "paused" })?.kind).toBe("ok");
        expect(transcodeSpeed({ ...slow, transcodeSpeed: 8.9 })).toMatchObject({ kind: "ok", label: "8.9×" });
        expect(transcodeSpeed({ ...slow, transcodeSpeed: 12.4 })).toMatchObject({ kind: "ok", label: "12×" });
    });

    it("never shows a speed outside a transcode (direct play can report 1000)", () => {
        expect(transcodeSpeed({ ...directPlayLan, transcodeSpeed: 1000 })).toBeNull();
    });
});

describe("qualityInfo", () => {
    it("direct play is Original with the delivered bitrate", () => {
        expect(qualityInfo(directPlayLan)).toMatchObject({ badge: "Original", text: "3.5 Mbps" });
    });

    it("a bandwidth-limited transcode shows delivered / source", () => {
        expect(qualityInfo(hwThrottled)).toMatchObject({ badge: "Limited", text: "1.9 / 6.2 Mbps" });
    });

    it("a transcode at or above the source bitrate is Converted, not Limited", () => {
        expect(qualityInfo(upconverted)).toMatchObject({ badge: "Converted", text: "20.3 Mbps" });
    });
});

describe("networkInfo", () => {
    it("keeps the public address but knows the client is on the LAN", () => {
        expect(networkInfo(directPlayLan)).toMatchObject({ isLocal: true, insecure: false, ip: "109.228.174.10" });
    });

    it("falls back to `local` when Plex sends no location", () => {
        expect(networkInfo({ ...directPlayLan, location: undefined, local: false }).isLocal).toBe(false);
    });

    it("flags an unencrypted remote stream only", () => {
        expect(networkInfo({ ...hwThrottled, secure: false }).insecure).toBe(true);
        expect(networkInfo({ ...directPlayLan, secure: false }).insecure).toBe(false);
    });

    it("shortens long IPv6 addresses", () => {
        expect(networkInfo({ ...hwThrottled, ip: "2001:0db8:85a3:0000:0000:8a2e:0370:7334" }).ip).toBe("2001:0db8:…:7334");
    });
});

describe("formatPlaybackTimes", () => {
    const H = 3_600_000;
    it("minutes mode keeps m:ss and pads elapsed to the total's width", () => {
        expect(formatPlaybackTimes(65_000, 2.37 * H, "minutes")).toBe("  1:05 / 142:12");
        expect(formatPlaybackTimes(130 * 60_000 + 5_000, 2.37 * H, "minutes")).toBe("130:05 / 142:12");
    });

    it("hours mode uses h:mm:ss for hour-plus items and m:ss below", () => {
        expect(formatPlaybackTimes(65_000, 2.37 * H, "hours")).toBe("0:01:05 / 2:22:12");
        expect(formatPlaybackTimes(65_000, 45 * 60_000, "hours")).toBe(" 1:05 / 45:00");
    });

    it("clamps elapsed to the duration", () => {
        expect(formatPlaybackTimes(50 * 60_000, 45 * 60_000, "minutes")).toBe("45:00 / 45:00");
    });
});

describe("changedSourceParts", () => {
    it("keeps only what the transcode changes", () => {
        expect(changedSourceParts(["H.264", "1080p"], ["H.264", "720p"])).toBe("1080p");
        expect(changedSourceParts(["H.265", "1080p"], ["H.264", "1080p"])).toBe("H.265");
        expect(changedSourceParts(["H.265", "4K"], ["H.264", "1080p"])).toBe("H.265 4K");
        expect(changedSourceParts(["EAC3", "5.1"], ["AAC", "5.1"])).toBe("EAC3");
    });

    it("falls back to the full source when nothing differs", () => {
        expect(changedSourceParts(["AAC", "2.0"], ["AAC", "2.0"])).toBe("AAC 2.0");
    });
});
