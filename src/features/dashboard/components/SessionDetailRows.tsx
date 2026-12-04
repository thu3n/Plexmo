"use client";

import type { ReactNode } from "react";
import { AudioLines, Captions, Cpu, Film, Gauge, Globe, House, LockOpen, TriangleAlert, type LucideIcon } from "lucide-react";
import type { PlexSession } from "@/lib/plex";
import { useLanguage } from "@/components/LanguageContext";
import { DetailBadge, formatAudioChannels, formatCodec, formatVideoRes } from "@/features/history/components/HistoryHelpers";
import { changedSourceParts, networkInfo, qualityInfo, transcodeEngine, transcodeSpeed } from "../utils/sessionFacts";

const DIM = "text-[10px] text-white/40";
const TEXT = "text-[10px] font-medium text-white/60 tabular-nums";

/**
 * One fact per row: a 12px icon (named for screen readers and on hover) and
 * the value. Values are sized to fit the card's narrowest side-by-side width;
 * anything pathological truncates with its full text in the title instead of
 * the old hover/tap marquee.
 */
const Row = ({ icon: Icon, label, title, children }: { icon: LucideIcon; label: string; title?: string; children: ReactNode }) => (
    <>
        <span role="img" aria-label={label} title={label} className="flex text-white/30">
            <Icon aria-hidden className="h-3 w-3" />
        </span>
        <div title={title} className="flex min-h-[18px] min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap">
            {children}
        </div>
    </>
);

/** Source → delivered, both visible at once; the source is dimmed text to save width. */
const Chain = ({ isDirect, source, delivered, sourceVariant = "success" }: { isDirect: boolean; source: string; delivered: ReactNode; sourceVariant?: "success" | "warning" }) =>
    isDirect ? (
        <DetailBadge variant={sourceVariant} className="min-w-0 shrink"><span className="min-w-0 truncate">{source}</span></DetailBadge>
    ) : (
        <>
            <span className={`${DIM} min-w-0 shrink truncate`}>{source} →</span>
            <DetailBadge variant="warning" className="shrink-0">{delivered}</DetailBadge>
        </>
    );

const isDirectDecision = (decision?: string) => decision === "direct play" || decision === "direct stream";

export const SessionDetailRows = ({ session }: { session: PlexSession }) => {
    const { t } = useLanguage();
    const decision = session.decision?.toLowerCase();
    const engine = transcodeEngine(session);
    const speed = transcodeSpeed(session);
    const quality = qualityInfo(session);
    const network = networkInfo(session);

    const originalContainer = session.originalContainer?.toUpperCase();
    const deliveredContainer = session.transcodeContainer?.toUpperCase();
    const remux = decision === "direct stream" && originalContainer && deliveredContainer && originalContainer !== deliveredContainer
        ? `${originalContainer}→${deliveredContainer}`
        : null;

    const videoSourceParts: [string, string] = [formatCodec(session.originalVideoCodec), formatVideoRes(session.originalHeight || session.resolution)];
    const videoDeliveredParts: [string, string] = [formatCodec(session.transcodeVideoCodec), formatVideoRes(session.transcodeHeight)];
    const audioSourceParts: [string, string] = [formatCodec(session.originalAudioCodec), formatAudioChannels(session.originalAudioChannels)];
    const audioDeliveredParts: [string, string] = [
        formatCodec(session.transcodeAudioCodec),
        session.transcodeAudioChannels === "2" ? "2.0" : formatAudioChannels(session.transcodeAudioChannels),
    ];
    const videoDirect = isDirectDecision(session.videoDecision);
    const audioDirect = isDirectDecision(session.audioDecision);
    const joinParts = (parts: [string, string]) => parts.filter(Boolean).join(" ");
    const subtitleSource = session.originalSubtitleCodec?.toUpperCase();
    const hasSubtitle = Boolean(session.originalSubtitleCodec || session.transcodeSubtitleCodec);

    return (
        <div className="grid grid-cols-[12px_minmax(0,1fr)] items-center gap-x-2 gap-y-[5px]">
            <Row icon={Cpu} label={t("session.stream")} title={[engine?.title, speed?.title].filter(Boolean).join(" · ") || undefined}>
                {decision === "transcode" ? (
                    <DetailBadge variant="warning" className="shrink-0">{t("session.transcode")}</DetailBadge>
                ) : decision === "direct stream" ? (
                    <DetailBadge variant="warning" className="shrink-0">Direct Stream</DetailBadge>
                ) : (
                    <DetailBadge variant="success" className="shrink-0">{t("session.directPlay")}</DetailBadge>
                )}
                {engine && (
                    <span className={`text-[10px] font-semibold ${engine.fellBack ? "text-amber-400" : "text-white/60"}`}>{engine.label}</span>
                )}
                {speed?.kind === "buffered" && <span className={DIM}>Buffered</span>}
                {speed?.kind === "ok" && <span className={TEXT}>{speed.label}</span>}
                {speed?.kind === "slow" && (
                    <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-400 tabular-nums">
                        <TriangleAlert aria-hidden className="h-3 w-3" />
                        {speed.label}
                    </span>
                )}
                {remux && <span className={DIM}>{remux}</span>}
            </Row>

            <Row icon={Gauge} label={t("session.quality")} title={quality.title}>
                <DetailBadge variant={quality.badge === "Original" ? "success" : "warning"} className="shrink-0">{quality.badge}</DetailBadge>
                {quality.text && <span className={`${TEXT} min-w-0 truncate`}>{quality.text}</span>}
            </Row>

            <Row icon={Film} label="Video">
                <Chain
                    isDirect={videoDirect}
                    source={videoDirect ? joinParts(videoSourceParts) : changedSourceParts(videoSourceParts, videoDeliveredParts)}
                    sourceVariant={session.videoDecision === "direct stream" ? "warning" : "success"}
                    delivered={joinParts(videoDeliveredParts)}
                />
            </Row>

            <Row icon={AudioLines} label="Audio">
                <Chain
                    isDirect={audioDirect}
                    source={audioDirect ? joinParts(audioSourceParts) : changedSourceParts(audioSourceParts, audioDeliveredParts)}
                    sourceVariant={session.audioDecision === "direct stream" ? "warning" : "success"}
                    delivered={joinParts(audioDeliveredParts)}
                />
            </Row>

            <Row icon={Captions} label="Subtitles">
                {!hasSubtitle ? (
                    <span className="text-[10px] text-white/30">—</span>
                ) : session.subtitleDecision === "burn" ? (
                    <Chain isDirect={false} source={subtitleSource || "SUB"} delivered="Burn" />
                ) : (
                    <Chain
                        isDirect={session.subtitleDecision !== "transcode"}
                        source={subtitleSource || "SUB"}
                        delivered={(session.transcodeSubtitleCodec || "").toUpperCase()}
                    />
                )}
            </Row>

            {/* Plex Relay is bandwidth-capped by Plex, so it stays a loud badge. */}
            <Row icon={network.isLocal ? House : Globe} label={t("session.location")} title={network.title}>
                {session.relayed && <DetailBadge variant="warning" className="shrink-0">{t("session.relay")}</DetailBadge>}
                {network.insecure && <LockOpen aria-label="Unencrypted connection" className="h-3 w-3 shrink-0 text-white/40" />}
                {network.ip ? (
                    <>
                        <span className="text-[9px] font-bold uppercase leading-none text-white/30">WAN</span>
                        <span className={`${TEXT} min-w-0 truncate leading-none`}>{network.ip}</span>
                    </>
                ) : (
                    <span className="text-[10px] text-white/30">—</span>
                )}
            </Row>
        </div>
    );
};
