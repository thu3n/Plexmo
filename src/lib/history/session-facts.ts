/**
 * Derives the queryable fact columns (migration v5) for a history row from the
 * session's final heartbeat meta. Single source of truth for the write path —
 * live session close, stale flush and Tautulli import all funnel through
 * insertHistoryRow, which calls this. The v5 migration backfill mirrors this
 * logic in SQL, v17 the subtitle/codec/source-bitrate columns.
 */

/** A row counts as watched at this share of the media runtime (Tautulli convention). */
export const WATCHED_THRESHOLD_PERCENT = 85;

export type SessionFacts = {
  transcode_decision: string | null;
  video_decision: string | null;
  audio_decision: string | null;
  video_resolution: string | null;
  stream_video_resolution: string | null;
  bitrate: number | null;
  bandwidth: number | null;
  location: string | null;
  relayed: number | null;
  view_offset_ms: number | null;
  percent_complete: number | null;
  watched: number | null;
  subtitle_decision: string | null;
  subtitle_codec: string | null;
  video_codec: string | null;
  audio_codec: string | null;
  source_bitrate: number | null;
};

const NULL_FACTS: SessionFacts = {
  transcode_decision: null,
  video_decision: null,
  audio_decision: null,
  video_resolution: null,
  stream_video_resolution: null,
  bitrate: null,
  bandwidth: null,
  location: null,
  relayed: null,
  view_offset_ms: null,
  percent_complete: null,
  watched: null,
  subtitle_decision: null,
  subtitle_codec: null,
  video_codec: null,
  audio_codec: null,
  source_bitrate: null,
};

/** Fields read from the PlexSession-shaped meta blob. */
type SessionMeta = {
  decision?: string;
  videoDecision?: string;
  audioDecision?: string;
  resolution?: string;
  originalHeight?: string;
  transcodeHeight?: string;
  quality?: string;
  bitrateKbps?: number;
  bandwidth?: number;
  location?: string;
  relayed?: boolean;
  viewOffset?: number;
  duration?: number;
  subtitleDecision?: string;
  originalSubtitleCodec?: string;
  /** Live captures write original*Codec; Tautulli imports write videoCodec/audioCodec. */
  originalVideoCodec?: string;
  videoCodec?: string;
  originalAudioCodec?: string;
  audioCodec?: string;
  originalBitrateKbps?: number;
};

/** "3.5 Mbps" -> 3500 kbps. */
const bitrateFromQuality = (quality?: string): number | null => {
  if (!quality) return null;
  const mbps = Number.parseFloat(quality.replace(" Mbps", ""));
  return Number.isFinite(mbps) ? Math.round(mbps * 1000) : null;
};

const positiveNumberOrNull = (value: unknown): number | null => {
  const n = Number(value);
  return value !== undefined && value !== null && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

export const extractSessionFacts = (meta_json: string | null | undefined): SessionFacts => {
  if (!meta_json) return NULL_FACTS;

  let meta: SessionMeta;
  try {
    meta = JSON.parse(meta_json) as SessionMeta;
  } catch {
    return NULL_FACTS;
  }

  const decision = meta.decision?.toLowerCase() ?? null;
  const viewOffset = Number(meta.viewOffset);
  const runtime = Number(meta.duration);

  const percentComplete =
    Number.isFinite(viewOffset) && Number.isFinite(runtime) && runtime > 0
      ? Math.min(100, Math.round((100 * viewOffset) / runtime))
      : null;

  return {
    transcode_decision: decision,
    video_decision: meta.videoDecision?.toLowerCase() ?? null,
    audio_decision: meta.audioDecision?.toLowerCase() ?? null,
    video_resolution: meta.originalHeight ?? meta.resolution ?? null,
    stream_video_resolution:
      decision === "transcode"
        ? meta.transcodeHeight ?? meta.resolution ?? null
        : meta.resolution ?? meta.originalHeight ?? null,
    bitrate: Number.isFinite(Number(meta.bitrateKbps)) && meta.bitrateKbps !== undefined
      ? Number(meta.bitrateKbps)
      : bitrateFromQuality(meta.quality),
    bandwidth: Number.isFinite(Number(meta.bandwidth)) && meta.bandwidth !== undefined
      ? Number(meta.bandwidth)
      : null,
    location: meta.location ?? null,
    relayed: meta.relayed === undefined ? null : meta.relayed ? 1 : 0,
    view_offset_ms: Number.isFinite(viewOffset) && meta.viewOffset !== undefined ? viewOffset : null,
    percent_complete: percentComplete,
    watched: percentComplete === null ? null : percentComplete >= WATCHED_THRESHOLD_PERCENT ? 1 : 0,
    subtitle_decision: meta.subtitleDecision?.toLowerCase() ?? null,
    subtitle_codec: meta.originalSubtitleCodec?.toLowerCase() ?? null,
    video_codec: (meta.originalVideoCodec ?? meta.videoCodec)?.toLowerCase() ?? null,
    audio_codec: (meta.originalAudioCodec ?? meta.audioCodec)?.toLowerCase() ?? null,
    source_bitrate: positiveNumberOrNull(meta.originalBitrateKbps),
  };
};

/** Wallclock duration minus pause and stall time = actual play time (seconds). */
export const playDurationOf = (
  durationSeconds: number,
  pausedCounter: number | null | undefined,
  bufferCounter?: number | null
): number => Math.max(0, durationSeconds - (pausedCounter ?? 0) - (bufferCounter ?? 0));
