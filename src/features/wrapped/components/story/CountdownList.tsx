"use client";

import clsx from "clsx";
import type { ThumbRef } from "@/lib/stats/media-thumbs";
import { countdownOrder, type Ranked } from "../../lib/story-countdown";
import { COUNTDOWN_STEP_MS } from "../../lib/story-timing";
import { Display } from "./Display";
import { DuotonePoster } from "./DuotonePoster";
import { useSlide } from "./story-context";
import { BODY, FG, HAIRLINE, LEAD, MUTED, SMALL } from "./type";

export type CountdownItem = { key: string | number; title: string; meta: string; thumb: ThumbRef | null };

/** The beat at which #1 takes the slide: straight after the teaser when there is nothing to count down. */
export const countdownTopBeat = (count: number): number => (count > 1 ? 2 : 1);

function Rows({ rows }: { rows: Ranked<CountdownItem>[] }) {
    const { animate } = useSlide();
    return (
        <ol className="flex flex-1 flex-col justify-center gap-4">
            {rows.map((row, i) => (
                <li
                    key={row.key}
                    className={clsx("flex items-center gap-4", animate && "story-rise")}
                    style={animate ? { animationDelay: `${i * COUNTDOWN_STEP_MS}ms` } : undefined}
                >
                    <span className="story-display w-[13cqw] shrink-0 text-[13cqw] font-black tabular-nums">{row.rank}</span>
                    <DuotonePoster thumb={row.thumb} variant="tile" className="h-[18cqw] w-[12cqw]" />
                    <span className="min-w-0 flex-1">
                        <span className={clsx("block truncate font-semibold", BODY)}>{row.title}</span>
                        <span className={clsx("block", SMALL, MUTED)}>{row.meta}</span>
                    </span>
                </li>
            ))}
        </ol>
    );
}

/**
 * A top list told as a countdown: #5 → #2 land one by one (beat 1), then #1
 * takes the whole slide on its duotone poster (beat 2). The runners-up stay
 * listed small under #1, so the still/final state loses nothing.
 */
export function CountdownList({ items, topLead }: { items: CountdownItem[]; topLead: string }) {
    const { beat, animate } = useSlide();
    const { rows, top } = countdownOrder(items);
    if (!top) return null;
    const topBeat = countdownTopBeat(items.length);
    const showTop = beat >= topBeat;

    if (!showTop) {
        return <div aria-hidden={beat < 1} className={clsx("flex flex-1 flex-col", beat < 1 && "invisible")}>{beat >= 1 && <Rows rows={rows} />}</div>;
    }
    return (
        <>
            <DuotonePoster thumb={top.thumb} variant="full" from={topBeat} />
            <div className={clsx("relative mt-auto", animate && "story-slam")}>
                <p className={clsx(LEAD, MUTED)}>{topLead}</p>
                <Display text={top.title} as="h2" className={clsx("mt-2 line-clamp-4", FG)} />
                <p className={clsx("mt-3 font-semibold", BODY)}>{top.meta}</p>
                {rows.length > 0 && (
                    <ol className={clsx("mt-5 space-y-1 border-t pt-3", HAIRLINE, SMALL, MUTED)}>
                        {[...rows].reverse().map((row) => (
                            <li key={row.key} className="truncate">
                                <span className="tabular-nums">{row.rank}.</span> {row.title}
                            </li>
                        ))}
                    </ol>
                )}
            </div>
        </>
    );
}
