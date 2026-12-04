const KBPS_PER_MBPS = 1000;

/** "1892" kbps → "1.9 Mbps"; undefined when unknown or not positive. */
export function formatDeliveredMbps(kbps: string | number | undefined): string | undefined {
    const value = Number(kbps);
    if (!Number.isFinite(value) || value <= 0) return undefined;
    return `${Math.round((value / KBPS_PER_MBPS) * 10) / 10} Mbps`;
}

/**
 * What a transcoded stream actually delivers, e.g. "480p · 1.9 Mbps".
 *
 * Replaces the old label that bucketed the bitrate into Plex's preset names
 * ("2 Mbps 720p"): the preset's resolution was a guess from bitrate alone and
 * contradicted the real target (a 480p transcode at 1.9 Mbps read "720p").
 * Plex doesn't report which preset the viewer picked, so show the facts.
 */
export function describeDeliveredQuality(targetResolution: string | undefined, deliveredKbps: string | number | undefined): string | undefined {
    const parts = [targetResolution || undefined, formatDeliveredMbps(deliveredKbps)].filter(Boolean);
    return parts.length ? parts.join(" · ") : undefined;
}
