"use client";

import { useCallback, useState } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import { FEATURES_OFF, MAX_SEGMENTS, buildStoryCards, type RewindFeatures, type StoryCardKey, type StoryContext } from "../lib/story-cards";
import { CARD_REGISTRY } from "../lib/card-registry";
import { useStoryNavigation } from "../hooks/useStoryNavigation";

function NavButton({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
    const Icon = side === "left" ? ChevronLeft : ChevronRight;
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-label={side === "left" ? "Previous card" : "Next card"}
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/10 disabled:opacity-30 sm:flex"
        >
            <Icon className="h-5 w-5" />
        </button>
    );
}

/** Segment bar for short stories; past MAX_SEGMENTS the segments get too thin, so a "6 / 18" counter. */
function StoryProgress({ cards, active, goTo }: { cards: StoryCardKey[]; active: number; goTo: (i: number) => void }) {
    if (cards.length > MAX_SEGMENTS) {
        return (
            <div className="mx-auto flex max-w-[380px] items-center gap-3 sm:max-w-[360px]">
                <div className="h-1 flex-1 rounded-full bg-white/10" aria-hidden>
                    <div className="h-full rounded-full bg-amber-400" style={{ width: `${((active + 1) / cards.length) * 100}%` }} />
                </div>
                <span className="text-xs tabular-nums text-white/60" aria-hidden>
                    {active + 1} / {cards.length}
                </span>
            </div>
        );
    }
    return (
        <div className="mx-auto flex max-w-[380px] gap-1 sm:max-w-[360px]" role="tablist" aria-label="Rewind cards">
            {cards.map((key, i) => (
                <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={i === active}
                    aria-label={`Card ${i + 1} of ${cards.length}`}
                    onClick={() => goTo(i)}
                    className="h-1 flex-1 rounded-full bg-white/10"
                >
                    <span className={clsx("block h-full rounded-full transition-colors", i <= active ? "bg-amber-400" : "bg-transparent")} />
                </button>
            ))}
        </div>
    );
}

/** Lazy cards start loading this many cards before they become current. */
const NEAR_DISTANCE = 1;

/** Swipeable card sequence: scroll-snap on touch, arrows/keys on desktop, progress on top. */
export function WrappedStory({
    data,
    serverSummary = null,
    features = FEATURES_OFF,
    scope = null,
}: {
    data: WrappedData;
    serverSummary?: WrappedServerSummary | null;
    features?: RewindFeatures;
    scope?: WrappedScope | null;
}) {
    // Lazy cards (taste match) report "nothing to show" after their fetch; they stay
    // mounted off-strip so they can come back if that changes.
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
    const { stripRef, active, goTo } = useStoryNavigation(cards.length);
    const current = cards[active];
    const ctx: StoryContext = {
        data,
        serverSummary,
        features,
        scope,
        setCardHidden,
        // Off-strip (hidden) cards count as near so they keep listening for a change.
        isNear: (key) => hidden.has(key) || Math.abs(cards.indexOf(key) - active) <= NEAR_DISTANCE,
    };

    return (
        <div>
            <StoryProgress cards={cards} active={active} goTo={goTo} />
            <p className="sr-only" aria-live="polite">
                {current && `Card ${active + 1} of ${cards.length}: ${CARD_REGISTRY[current].title}`}
            </p>

            <div className="mt-4 flex items-center justify-center gap-4">
                <NavButton side="left" disabled={active === 0} onClick={() => goTo(active - 1)} />
                <div
                    ref={stripRef}
                    className="relative flex w-full max-w-[1200px] snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-[max(0px,calc(50%-190px))] pb-2 [scrollbar-width:none] sm:px-[calc(50%-180px)] [&::-webkit-scrollbar]:hidden"
                >
                    {cards.map((key) => (
                        <div key={key} className="shrink-0 snap-center">
                            {CARD_REGISTRY[key].render(ctx)}
                        </div>
                    ))}
                </div>
                <NavButton side="right" disabled={active === cards.length - 1} onClick={() => goTo(active + 1)} />
            </div>
            {all.filter((key) => hidden.has(key)).map((key) => (
                <div key={key} hidden>
                    {CARD_REGISTRY[key].render(ctx)}
                </div>
            ))}
        </div>
    );
}
