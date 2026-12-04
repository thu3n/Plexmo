"use client";

import type { PlexSession } from "@/lib/plex";
import { avatarSrc } from "@/lib/avatar";
import { memo, useCallback, useState } from "react";
import Link from "next/link";
import { getPlayerIcon } from "@/features/history/components/HistoryHelpers";
import { stateColor } from "../utils/sessionUtils";
import { SessionElapsedTime, SessionPausedFor, SessionProgressBar } from "./SessionProgress";
import { SessionDetailRows } from "./SessionDetailRows";
import { StopStreamDialog } from "./StopStreamDialog";
import { useSessionActions } from "../hooks/useSessionActions";
import { withBase } from "@/lib/base-path";

// The poster column is 168x252 CSS px. Requesting 3x that from the PMS photo
// transcoder keeps it sharp on high-DPR screens, while sparing the browser a
// ~6x downscale of the full-size original — inside the card's composited
// (transformed) layer that downscale is coarsely filtered and looks pixelated.
const POSTER_SRC_WIDTH = 504;
const POSTER_SRC_HEIGHT = 756;

const StateGlyph = ({ state, isStalled }: { state: string; isStalled: boolean }) =>
    state === "paused" ? (
        <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" /></svg>
    ) : isStalled ? (
        <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9" /></svg>
    ) : (
        <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
    );

const SessionCardInner = ({ session, serverColor, isLimitExceeded }: { session: PlexSession; serverColor?: string; isLimitExceeded?: boolean }) => {
    const { stopStream, isTerminating, stopped, stopError, clearStopError } = useSessionActions();

    const barColor = serverColor || "#f59e0b";
    // A frozen client often keeps reporting "playing"; the sync flags it.
    const isStalled = session.state === "buffering" || (session.state === "playing" && session.stalled === true);
    // A frozen client must not look like it is advancing: stop the local ticker.
    const tickerState = isStalled ? "buffering" : session.state;
    const stateLabel = session.state === "playing" && isStalled ? "Stalled — position not moving" : session.state;
    const isPaused = session.state === "paused";
    const isTV = /^(S\d+|\d+x\d+)/.test(session.subtitle || "") || /^S\d+ E\d+$/.test(session.subtitle || "");
    // Episodes lead with the show: "Outlander" reads, "Outlander - Season 8 • So…" didn't.
    const displayTitle = isTV && session.grandparentTitle ? session.grandparentTitle : session.title;
    const subline = [isTV ? session.subtitle : session.year, session.user].filter(Boolean).join(" · ");

    const [showStopConfirm, setShowStopConfirm] = useState(false);
    const closeStopConfirm = useCallback(() => {
        setShowStopConfirm(false);
        clearStopError();
    }, [clearStopError]);

    // Touch has no hover: a tap toggles the reveal hover gives on desktop (the stop button).
    const [revealed, setRevealed] = useState(false);
    const handleCardTap = (event: React.MouseEvent<HTMLDivElement>) => {
        if (!window.matchMedia("(hover: none)").matches) return;
        if ((event.target as HTMLElement).closest("a,button,input,[role=alertdialog]")) return;
        setRevealed((prev) => !prev);
    };

    const handleStop = async (reason: string) => {
        const id = session.sessionId || session.sessionKey;
        if (id && (await stopStream(id, session.serverId, reason))) setShowStopConfirm(false);
    };

    const posterSrc = session.thumb
        ? withBase(`/api/image?path=${encodeURIComponent(session.thumb)}&serverId=${session.serverId || ""}&w=${POSTER_SRC_WIDTH}&h=${POSTER_SRC_HEIGHT}`)
        : null;

    return (
        <div
            onClick={handleCardTap}
            data-reveal={revealed}
            className={`@container group glass-panel rounded-2xl overflow-hidden flex flex-col h-full transform transition-[transform,box-shadow] duration-300 hover:scale-[1.01] hover:shadow-2xl hover:shadow-black/50 relative ${isLimitExceeded ? "ring-2 ring-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.3)]" : ""} ${stopped ? "opacity-50" : ""}`}
        >
            {isLimitExceeded && (
                <div className="absolute top-0 left-0 z-50 bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-br-lg shadow-lg flex items-center gap-1 motion-safe:animate-pulse">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3">
                        <path fillRule="evenodd" d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clipRule="evenodd" />
                    </svg>
                    LIMIT EXCEEDED
                </div>
            )}

            {showStopConfirm && (
                <StopStreamDialog user={session.user} isTerminating={isTerminating} error={stopError} onCancel={closeStopConfirm} onConfirm={handleStop} />
            )}

            {/* Stop button (hover reveal) — top-left over the poster so it never
                covers the avatar link; nudged below the limit badge when shown */}
            {!stopped && (
                <button
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowStopConfirm(true);
                    }}
                    className={`absolute ${isLimitExceeded ? "top-7" : "top-2"} left-2 z-40 bg-black/70 hover:bg-rose-500 text-white p-2 rounded-full opacity-0 group-hover:opacity-100 group-data-[reveal=true]:opacity-100 focus-visible:opacity-100 transition-all duration-300 shadow-xl translate-y-2 group-hover:translate-y-0 group-data-[reveal=true]:translate-y-0`}
                    title="Stop stream"
                    aria-label={`Stop ${session.user}'s stream`}
                >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                        <path fillRule="evenodd" d="M4.5 7.5a3 3 0 013-3h9a3 3 0 013 3v9a3 3 0 01-3 3h-9a3 3 0 01-3-3v-9z" clipRule="evenodd" />
                    </svg>
                </button>
            )}

            {/* Side by side from a 21rem card (poster 168x252, unchanged look);
                narrower cards (small phones) stack: small poster beside the
                header, detail rows full width underneath. Keyed on the card's
                own width, since column count — not viewport — decides it. */}
            <div className="grid w-full grid-cols-[5rem_minmax(0,1fr)] @min-[21rem]:h-[252px] @min-[21rem]:grid-cols-[168px_minmax(0,1fr)] @min-[21rem]:grid-rows-[auto_minmax(0,1fr)]">
                <div className="relative ml-3 mt-3 aspect-[2/3] self-start overflow-hidden rounded-lg bg-slate-900 ring-1 ring-white/10 @min-[21rem]:row-span-2 @min-[21rem]:m-0 @min-[21rem]:aspect-auto @min-[21rem]:h-full @min-[21rem]:rounded-none @min-[21rem]:border-r @min-[21rem]:border-white/5 @min-[21rem]:ring-0">
                    {posterSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={posterSrc} alt={session.title} className={`h-full w-full object-cover transition-opacity ${isPaused ? "opacity-60" : "opacity-90 group-hover:opacity-100"}`} />
                    ) : (
                        <div className="flex h-full w-full items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={withBase("/images/Plexmo_icon.png")} alt="" className="h-1/4 w-1/4 object-contain opacity-20 grayscale" />
                        </div>
                    )}
                    {isPaused && session.pausedSince !== undefined && (
                        <div className="absolute bottom-1.5 left-1.5 flex items-start gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 @min-[21rem]:bottom-2 @min-[21rem]:left-2">
                            {/* The glyph yields its width on the small stacked poster so the countdown fits. */}
                            <span className="mt-px @max-[21rem]:hidden"><StateGlyph state="paused" isStalled={false} /></span>
                            <SessionPausedFor pausedSince={session.pausedSince} stopAfterMinutes={session.pauseStopAfterMinutes} />
                        </div>
                    )}
                    <div className="absolute top-1.5 right-1.5 shadow-lg @min-[21rem]:top-2 @min-[21rem]:right-2" title={session.player}>
                        {session.player && getPlayerIcon(session.player, session.platform, "w-5 h-5 @min-[21rem]:w-6 @min-[21rem]:h-6 rounded-md shadow-lg")}
                    </div>
                </div>

                <div className="flex min-w-0 flex-col gap-0.5 bg-gradient-to-b from-white/5 to-white/[0.025] px-3 pt-2.5 pb-2 @min-[21rem]:border-b @min-[21rem]:border-white/5">
                    <div className="flex items-start justify-between gap-2">
                        <span title={session.title} className="line-clamp-2 text-sm font-bold leading-tight text-white transition-colors group-hover:text-amber-400 @min-[21rem]:line-clamp-1">
                            {displayTitle}
                        </span>
                        <Link
                            href={`/settings/users/${encodeURIComponent(session.user)}?from=dashboard`}
                            title={session.user}
                            className="shrink-0 rounded-full ring-2 ring-white/10 hover:ring-amber-400/60 transition-shadow"
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={avatarSrc(session.userThumb, session.user)} alt="" loading="lazy" className="h-6 w-6 rounded-full object-cover" />
                        </Link>
                    </div>
                    <span title={subline} className="truncate text-[11px] font-medium text-white/50">{subline}</span>
                </div>

                <div className="col-span-2 flex min-w-0 flex-col gap-2 bg-gradient-to-b from-white/[0.025] to-transparent px-3 pt-2.5 pb-3 @min-[21rem]:col-span-1 @min-[21rem]:col-start-2 @min-[21rem]:overflow-hidden @min-[21rem]:pt-2">
                    <SessionDetailRows session={session} />

                    <div className="mt-auto flex items-center justify-between gap-2 text-[11px] font-medium text-white/50">
                        <span className="flex min-w-0 items-center gap-1.5">
                            <span className={stateColor(isStalled ? "buffering" : session.state)} title={stateLabel} role="img" aria-label={stateLabel}>
                                <StateGlyph state={session.state} isStalled={isStalled} />
                            </span>
                            <SessionElapsedTime viewOffset={session.viewOffset} duration={session.duration} state={tickerState} />
                        </span>
                    </div>
                </div>
            </div>

            <SessionProgressBar
                viewOffset={session.viewOffset}
                duration={session.duration}
                state={tickerState}
                color={barColor}
                className={`relative h-1 ${isPaused ? "opacity-50" : ""}`}
            />
        </div>
    );
};

// Memo with a serialized-session comparator: the 5s SWR poll rebuilds every
// object identity, so a reference compare would re-render (and on iOS WebKit
// re-rasterize the glass layers of) every card even when nothing changed.
// Sessions are small plain-JSON API objects with stable field order, so
// stringify is a robust cheap deep-equal here.
export const SessionCard = memo(SessionCardInner, (prev, next) =>
    prev.serverColor === next.serverColor &&
    prev.isLimitExceeded === next.isLimitExceeded &&
    JSON.stringify(prev.session) === JSON.stringify(next.session),
);
