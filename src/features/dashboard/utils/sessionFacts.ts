import type { PlexSession } from "@/lib/plex";

/**
 * Pure derivations for the Now Playing card's detail rows. Kept out of the
 * components so every rule (when to warn, what to label) is unit-tested
 * against shapes seen in live Plex sessions.
 */

const KBPS_PER_MBPS = 1000;
/** Delivered below this share of the source counts as "Limited" (ignores muxing overhead noise). */
const LIMITED_BITRATE_RATIO = 0.95;
const SPEED_WHOLE_NUMBER_FROM = 10;
const IPV6_SHORTEN_FROM = 20;

const mbps = (kbps: number): string => `${Math.round((kbps / KBPS_PER_MBPS) * 10) / 10}`;

export type EngineInfo = { label: string; fellBack: boolean; title: string };

/** HW/SW for the video transcode (decode→encode); null unless video is transcoded. */
export function transcodeEngine(session: PlexSession): EngineInfo | null {
    if (session.videoDecision !== "transcode") return null;
    const decode = session.transcodeHwDecoding ? "HW" : "SW";
    const encode = session.transcodeHwEncoding ? "HW" : "SW";
    const fellBack = Boolean(session.transcodeHwRequested) && encode === "SW";
    return {
        label: decode === encode ? decode : `${decode}→${encode}`,
        fellBack,
        title: fellBack
            ? "Hardware transcoding requested — fell back to software"
            : `Decode: ${session.transcodeHwDecoding || "software"} · Encode: ${session.transcodeHwEncoding || "software"}`,
    };
}

export type SpeedInfo =
    | { kind: "buffered"; title: string }
    | { kind: "ok"; label: string; title: string }
    | { kind: "slow"; label: string; title: string };

/**
 * Transcoder speed. Plex reports speed 0 with throttled=1 once it has buffered
 * far enough ahead — that is the healthy steady state, never a warning. Only a
 * playing, un-throttled transcode below realtime is falling behind.
 */
export function transcodeSpeed(session: PlexSession): SpeedInfo | null {
    if (session.decision !== "transcode") return null;
    if (session.throttled) return { kind: "buffered", title: "Transcoder paused — Plex is buffered ahead (normal)" };
    const speed = session.transcodeSpeed;
    if (speed === undefined || !Number.isFinite(speed)) return null;
    const label = `${speed >= SPEED_WHOLE_NUMBER_FROM ? Math.round(speed) : Math.round(speed * 10) / 10}×`;
    if (speed < 1 && session.state === "playing") {
        return { kind: "slow", label, title: `Transcoder can't keep up (${label} realtime)` };
    }
    return { kind: "ok", label, title: `Transcoding at ${label} realtime` };
}

export type QualityInfo = { badge: "Original" | "Limited" | "Converted"; text: string | null; title: string };

export function qualityInfo(session: PlexSession): QualityInfo {
    const delivered = session.deliveredBitrateKbps;
    const source = session.originalBitrateKbps;
    const deliveredText = session.quality ?? (delivered ? `${mbps(delivered)} Mbps` : null);
    if (session.decision !== "transcode") {
        return { badge: "Original", text: deliveredText, title: "Streaming the file as-is" };
    }
    if (delivered && source && delivered < source * LIMITED_BITRATE_RATIO) {
        return {
            badge: "Limited",
            text: `${mbps(delivered)} / ${mbps(source)} Mbps`,
            title: "Delivered / source bitrate — the viewer's quality setting or bandwidth forces a lower bitrate",
        };
    }
    return { badge: "Converted", text: deliveredText, title: "Transcoded for the client (not bandwidth-limited)" };
}

export type NetworkInfo = { isLocal: boolean; insecure: boolean; ip: string | null; title: string };

const shortenIp = (ip: string): string => {
    if (!ip.includes(":") || ip.length < IPV6_SHORTEN_FROM) return ip;
    const groups = ip.split(":");
    return `${groups[0]}:${groups[1]}:…:${groups[groups.length - 1]}`;
};

/**
 * The IP is always the client's public address (deliberate), so it is labelled
 * WAN even for a LAN client; the row icon carries LAN vs remote.
 */
export function networkInfo(session: PlexSession): NetworkInfo {
    const isLocal = session.location ? session.location === "lan" : session.local === true;
    const insecure = session.secure === false && !isLocal;
    const parts = [
        isLocal ? "LAN client" : "Remote client",
        session.ip ? `public (WAN) address ${session.ip}` : null,
        session.relayed ? "via Plex Relay" : null,
        session.secure === false ? "unencrypted" : session.secure ? "encrypted" : null,
    ].filter(Boolean);
    return { isLocal, insecure, ip: session.ip ? shortenIp(session.ip) : null, title: parts.join(" · ") };
}

export type TimeFormat = "minutes" | "hours";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const FIGURE_SPACE = " ";
const pad2 = (n: number) => n.toString().padStart(2, "0");

/**
 * "elapsed / total". In "hours" mode both sides use h:mm:ss once the item is an
 * hour or longer; "minutes" keeps m:ss (e.g. 130:05). Elapsed minutes are padded
 * with figure spaces to the total's width so tabular digits never jitter.
 */
export function formatPlaybackTimes(elapsedMs: number, durationMs: number, mode: TimeFormat): string {
    const total = Math.max(0, Math.floor(durationMs / MS_PER_SECOND));
    const elapsed = Math.min(Math.max(0, Math.floor(elapsedMs / MS_PER_SECOND)), total || Number.MAX_SAFE_INTEGER);
    const useHours = mode === "hours" && total >= SECONDS_PER_MINUTE * MINUTES_PER_HOUR;

    const format = (seconds: number, minuteWidth: number) => {
        const s = seconds % SECONDS_PER_MINUTE;
        if (useHours) {
            const h = Math.floor(seconds / (SECONDS_PER_MINUTE * MINUTES_PER_HOUR));
            const m = Math.floor(seconds / SECONDS_PER_MINUTE) % MINUTES_PER_HOUR;
            return `${h}:${pad2(m)}:${pad2(s)}`;
        }
        const m = Math.floor(seconds / SECONDS_PER_MINUTE).toString().padStart(minuteWidth, FIGURE_SPACE);
        return `${m}:${pad2(s)}`;
    };

    const totalMinuteWidth = Math.floor(total / SECONDS_PER_MINUTE).toString().length;
    return `${format(elapsed, totalMinuteWidth)} / ${format(total, 1)}`;
}

/**
 * The source side of a "source → delivered" chain, reduced to the parts that
 * actually change (e.g. "1080p" for H.264 1080p → H.264 720p, "H.265" for
 * H.265 1080p → H.264 1080p) so the chain fits the card without truncating.
 */
export function changedSourceParts(source: [string, string], delivered: [string, string]): string {
    const changed = source.filter((part, i) => part && part !== delivered[i]);
    return (changed.length ? changed : source.filter(Boolean)).join(" ");
}
