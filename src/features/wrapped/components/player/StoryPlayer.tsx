"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import { FEATURES_OFF, buildStoryCards, type RewindFeatures, type StoryCardKey, type StoryContext } from "../../lib/story-cards";
import { CARD_REGISTRY, cardSchedule } from "../../lib/card-registry";
import { assignFields, fieldStyle } from "../../lib/story-fields";
import { BACKDROP_TRANSITION_MS } from "../../lib/story-timing";
import { storyDisplayFont } from "../../lib/story-font";
import { useReducedMotion } from "../../hooks/useEnvironmentFlags";
import { useStoryPlayer } from "../../hooks/useStoryPlayer";
import { useStoryGestures } from "../../hooks/useStoryGestures";
import { usePlayerDialog } from "../../hooks/usePlayerDialog";
import { StoryActionsContext } from "../story/story-context";
import { SlideFrame } from "./SlideFrame";
import { StoryTopBar } from "./StoryTopBar";

/** Slides this close to the current one stay mounted (images preload, lazy cards prefetch). */
const NEAR_DISTANCE = 1;
/** The page behind the desktop stage is the slide colour, dimmed so the stage reads as the screen. */
const BACKDROP_DIM = "78%";

const noopSubscribe = () => () => {};

const SIDE_BUTTON =
    "hidden h-12 w-12 shrink-0 items-center justify-center rounded-full text-[color:var(--story-fg)] transition-[background-color] hover:bg-[color-mix(in_srgb,var(--story-fg)_14%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--story-fg)] disabled:opacity-30 sm:flex";

/**
 * Full-screen Rewind story: one slide at a time, auto-advancing, tap/keys/
 * swipe to drive. Mount it to open it; `onClose` unmounts it.
 */
export function StoryPlayer({
    data,
    serverSummary = null,
    features = FEATURES_OFF,
    scope = null,
    onClose,
}: {
    data: WrappedData;
    serverSummary?: WrappedServerSummary | null;
    features?: RewindFeatures;
    scope?: WrappedScope | null;
    onClose: () => void;
}) {
    const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
    const dialogRef = useRef<HTMLDivElement>(null);
    const reducedMotion = useReducedMotion();

    // Lazy cards (taste match) report "nothing to show" after their fetch; they stay
    // mounted off-stage so they can come back if that changes.
    const [hidden, setHidden] = useState<ReadonlySet<StoryCardKey>>(() => new Set());
    const setCardHidden = useCallback((key: StoryCardKey, hide: boolean) => {
        setHidden((prev) => {
            if (prev.has(key) === hide) return prev;
            const next = new Set(prev);
            if (hide) next.add(key);
            else next.delete(key);
            return next;
        });
    }, []);

    const all = buildStoryCards({ data, serverSummary, features, scope });
    const cards = all.filter((key) => !hidden.has(key));
    const fields = assignFields(cards);
    const baseCtx: StoryContext = { data, serverSummary, features, scope, setCardHidden };

    const player = useStoryPlayer({
        count: cards.length,
        scheduleAt: (i) => cardSchedule(cards[i], baseCtx),
        reducedMotion,
    });
    const { index } = player;
    const current = cards[index];
    const ctx: StoryContext = {
        ...baseCtx,
        // Off-stage (hidden) cards count as near so they keep listening for a change.
        isNear: (key) => hidden.has(key) || Math.abs(cards.indexOf(key) - index) <= NEAR_DISTANCE,
    };

    const gestures = useStoryGestures({ onBack: player.prev, onForward: player.forward, onClose, setHeld: player.setHeld });
    usePlayerDialog(dialogRef, player.blocked, {
        onClose,
        onBack: player.prev,
        onForward: player.forward,
        onTogglePause: player.togglePause,
    });
    const actions = useMemo(() => ({ setHold: player.setHold, restart: player.restart, close: onClose }), [player.setHold, player.restart, onClose]);

    if (!mounted || !current) return null;
    const field = fieldStyle(fields[index]);
    const timed = !reducedMotion && player.schedule.autoAdvance;

    return createPortal(
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${data.userName}'s ${data.year} Rewind`}
            tabIndex={-1}
            className={clsx(storyDisplayFont.variable, "fixed inset-0 z-[90] flex items-center justify-center gap-6 overscroll-contain outline-none")}
            style={{
                ...field,
                backgroundColor: `color-mix(in srgb, var(--story-bg) ${BACKDROP_DIM}, black)`,
                transition: reducedMotion ? undefined : `background-color ${BACKDROP_TRANSITION_MS}ms ease`,
            }}
        >
            <button type="button" aria-label="Previous slide" onClick={player.prev} className={SIDE_BUTTON}>
                <ChevronLeft className="h-7 w-7" aria-hidden />
            </button>
            <div className="@container relative h-dvh w-full touch-none select-none overflow-hidden bg-[var(--story-bg)] sm:aspect-[9/16] sm:h-[calc(100dvh-48px)] sm:w-auto sm:rounded-[28px] sm:shadow-2xl sm:shadow-black/50"
            >
                <StoryTopBar
                    count={cards.length}
                    index={index}
                    generation={player.generation}
                    duration={player.schedule.duration}
                    running={player.running}
                    timed={timed}
                    paused={player.paused}
                    onTogglePause={player.togglePause}
                    onClose={onClose}
                />
                <p className="sr-only" aria-live="polite">
                    Card {index + 1} of {cards.length}: {CARD_REGISTRY[current].title}
                </p>
                <StoryActionsContext.Provider value={actions}>
                    <div data-testid="story-stage" className="absolute inset-0" {...gestures}>
                        {cards.map((key, i) =>
                            Math.abs(i - index) <= NEAR_DISTANCE ? (
                                <SlideFrame key={key} position={i - index} beat={player.beat} animate={!reducedMotion} field={fields[i]}>
                                    {CARD_REGISTRY[key].render(ctx)}
                                </SlideFrame>
                            ) : null,
                        )}
                    </div>
                    {all.filter((key) => hidden.has(key)).map((key) => (
                        <div key={key} hidden>
                            {CARD_REGISTRY[key].render(ctx)}
                        </div>
                    ))}
                </StoryActionsContext.Provider>
            </div>
            <button type="button" aria-label="Next slide" onClick={player.forward} disabled={index === cards.length - 1} className={SIDE_BUTTON}>
                <ChevronRight className="h-7 w-7" aria-hidden />
            </button>
        </div>,
        document.body,
    );
}
