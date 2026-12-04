// All exported Plex domain types. Extracted from the original src/lib/plex.ts (refactor #4).

export const VIDEO_RESOLUTION_OVERRIDES: Record<string, string> = {
  "1080": "1080p",
  "720": "720p",
  "576": "576p",
  "480": "480p",
  "sd": "SD",
};

export interface PlexStream {
  id?: string;
  streamType?: string | number;
  selected?: string | number | boolean;
  decision?: string;
  codec?: string;
  displayTitle?: string;
  title?: string;
  bitrate?: string | number;
  height?: string | number;
  width?: string | number;
  channels?: string | number;
  audioChannelLayout?: string;
  [key: string]: unknown;
}

export interface PlexPart {
  id?: string;
  decision?: string;
  Stream?: PlexStream | PlexStream[];
  selected?: boolean | string;
  [key: string]: unknown;
}

export interface PlexMedia {
  id?: string;
  Part?: PlexPart | PlexPart[];
  videoResolution?: string;
  height?: string | number;
  bitrate?: string | number;
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  audioChannels?: string | number;
  selected?: boolean;
  [key: string]: unknown;
}

export interface PlexMetadata {
  ratingKey?: string;
  key?: string;
  guid?: string;
  type?: string;
  title?: string;
  originalTitle?: string;
  grandparentTitle?: string;
  parentTitle?: string;
  summary?: string;
  tagline?: string;
  thumb?: string;
  parentThumb?: string;
  grandparentThumb?: string;
  parentIndex?: string | number;
  index?: string | number;
  year?: string | number;
  duration?: string | number;
  viewOffset?: string | number;
  live?: string;
  Media?: PlexMedia | PlexMedia[];
  TranscodeSession?: {
    videoDecision?: string;
    audioDecision?: string;
    subtitleDecision?: string;
    container?: string;
    videoCodec?: string;
    audioCodec?: string;
    height?: string | number;
    audioChannels?: string | number;
    transcodeHwRequested?: string | number;
    transcodeHwDecoding?: string;
    transcodeHwEncoding?: string;
    throttled?: string | number;
    speed?: string | number;
    progress?: string | number;
    [key: string]: unknown;
  };
  Session?: { bandwidth?: string | number; location?: string; id?: string };
  Player?: { platform?: string; product?: string; title?: string; state?: string; address?: string; remotePublicAddress?: string; local?: string | number; relayed?: string | number; secure?: string | number };
  User?: { title?: string; thumb?: string; id?: string; username?: string };
  Guid?: { id: string }[];
  Directory?: PlexMetadata[];
  Video?: PlexMetadata[];
  Track?: PlexMetadata[];
  [key: string]: unknown;
}

export interface PlexMediaContainer<T = PlexMetadata> {
  MediaContainer: {
    size?: string | number;
    totalSize?: string | number; // Total matching items on paginated responses
    friendlyName?: string; // Server Name
    Directory?: T | T[];
    Video?: T | T[];
    Track?: T | T[];
    User?: PlexUserRaw | PlexUserRaw[];
    [key: string]: unknown;
  };
}

export interface PlexUserRaw {
  id: string;
  title?: string;
  username?: string;
  email: string;
  thumb: string;
  filterAll: string;
  filterMovies: string;
  filterMusic: string;
  filterPhotos: string;
  filterTelevision: string;
  [key: string]: unknown;
}

// Legacy alias for compatibility with existing code during refactor
export type RawVideo = PlexMetadata;
export type RawSessionsResponse = PlexMediaContainer<PlexMetadata>;

export type PlexServerConfig = {
  id?: string;
  name?: string;
  baseUrl: string;
  token: string;
};

export type PlexSession = {
  /** Globally unique stream id: `${serverId}:${sessionKey}`. NOT a media id. */
  id: string;
  /** Plex per-stream key, unique per server while the stream lives. */
  sessionKey?: string;
  /** Plex Session.id — required by /status/sessions/terminate. */
  sessionId?: string;
  /** Plex metadata type: movie | episode | track | clip | ... */
  type?: string;
  /** Canonical plex:// guid of the played item. */
  guid?: string;
  /** For episodes: the show's plex:// guid. */
  grandparentGuid?: string;
  title: string;
  grandparentTitle?: string;
  parentTitle?: string;
  originalTitle?: string;
  subtitle?: string;
  /** Position stood still during the last sync interval although Plex reports the stream active. Set by the dashboard API. */
  stalled?: boolean;
  /** Epoch ms the session paused (Plexmo's own tracking). Set by the dashboard API. */
  pausedSince?: number;
  /** Dashboard-only: an enforcing kill-paused rule stops this session after this many minutes paused. */
  pauseStopAfterMinutes?: number;
  parentIndex?: string | number;
  index?: string | number;
  user: string;
  userId?: string;
  username?: string;
  userThumb?: string;
  platform?: string;
  device?: string;
  state: string;
  bandwidth: number;
  decision?: string;
  quality?: string;
  /** Stream video bitrate in kbps (exact — `quality` is the rounded label). */
  bitrateKbps?: number;
  /** Source file bitrate in kbps — stream < source on WAN means quality/bandwidth-limited. */
  originalBitrateKbps?: number;
  /** Total bitrate actually delivered (the transcode target when transcoding). */
  deliveredBitrateKbps?: number;
  location?: string;
  /** Player is on the server's local network. */
  local?: boolean;
  /** Stream goes via Plex Relay — capped by Plex (operationally important). */
  relayed?: boolean;
  /** Connection is encrypted. */
  secure?: boolean;
  progressPercent: number | null;
  duration: number;
  viewOffset: number;
  resolution?: string;
  thumb?: string;
  serverName?: string;
  serverId?: string;
  ratingKey?: string;
  year?: string;
  player?: string;
  container?: string;
  ip?: string;
  videoDecision?: string;
  audioDecision?: string;
  subtitleDecision?: string;
  isOriginalQuality: boolean;
  originalContainer?: string;
  transcodeContainer?: string;
  originalVideoCodec?: string;
  transcodeVideoCodec?: string;
  originalAudioCodec?: string;
  transcodeAudioCodec?: string;
  originalAudioChannels?: string;
  transcodeAudioChannels?: string;
  originalHeight?: string;
  transcodeHeight?: string;
  qualityProfile?: string;
  throttled?: boolean;
  transcodeSpeed?: number;
  transcodeHwRequested?: boolean;
  transcodeHwDecoding?: string;
  transcodeHwEncoding?: string;
  originalSubtitleCodec?: string;
  transcodeSubtitleCodec?: string;
  parentThumb?: string;
  grandparentThumb?: string;
  Guid?: { id: string }[];
};

export type SessionSummary = {
  active: number;
  directPlay: number;
  /** Container remux (decision "copy") — cheap but not free, so counted apart. */
  directStream: number;
  transcoding: number;
  paused: number;
  bandwidth: number;
  serverName?: string;
};

export interface PlexUser {
  id: string;
  title: string;
  username: string;
  email: string;
  thumb: string;
  filterAll: string;
  filterMovies: string;
  filterMusic: string;
  filterPhotos: string;
  filterTelevision: string;
  serverName: string;
  serverId: string;
  isAdmin: boolean;
}
