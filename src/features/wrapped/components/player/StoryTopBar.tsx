import clsx from "clsx";
import type { ReactNode } from "react";
import { Pause, Play, X } from "lucide-react";
import { MAX_SEGMENTS } from "../../lib/story-cards";

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
    return (
        <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--story-fg)] transition-[background-color] hover:bg-[color-mix(in_srgb,var(--story-fg)_14%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--story-fg)]"
        >
            {children}
        </button>
    );
}

/**
 * Segmented progress (one per slide; the current one fills over the slide's
 * duration, a CSS animation paused with the story clock) plus Pause and
 * Close. Past MAX_SEGMENTS the segments just get thinner.
 */
export function StoryTopBar({
    count,
    index,
    generation,
    duration,
    running,
    timed,
    paused,
    onTogglePause,
    onClose,
}: {
    count: number;
    index: number;
    /** Changes on every navigation, restarting the fill animation. */
    generation: number;
    duration: number;
    running: boolean;
    /** False when the current slide has no clock (reduced motion, the summary): its segment shows full. */
    timed: boolean;
    paused: boolean;
    onTogglePause: () => void;
    onClose: () => void;
}) {
    const thin = count > MAX_SEGMENTS;
    return (
        <div className="absolute inset-x-0 top-0 z-20 px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
            <div aria-hidden className={clsx("flex", thin ? "gap-[3px]" : "gap-1")}>
                {Array.from({ length: count }, (_, i) => (
                    <div
                        key={i}
                        data-story-segment
                        className={clsx("flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--story-fg)_30%,transparent)]", thin ? "h-[2px]" : "h-[3px]")}
                    >
                        {(i < index || (i === index && !timed)) && <div className="h-full w-full bg-[var(--story-fg)]" />}
                        {i === index && timed && (
                            <div
                                key={generation}
                                className="story-fill h-full w-full bg-[var(--story-fg)]"
                                style={{ animationDuration: `${duration}ms`, animationPlayState: running ? "running" : "paused" }}
                            />
                        )}
                    </div>
                ))}
            </div>
            <div className="mt-1.5 flex justify-end">
                {timed && (
                    <IconButton label={paused ? "Play story" : "Pause story"} onClick={onTogglePause}>
                        {paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
                    </IconButton>
                )}
                <IconButton label="Close story" onClick={onClose}>
                    <X className="h-6 w-6" aria-hidden />
                </IconButton>
            </div>
        </div>
    );
}
