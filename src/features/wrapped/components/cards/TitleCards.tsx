import clsx from "clsx";
import type { WrappedData, WrappedTitle } from "@/lib/stats/wrapped";
import { BingeExplainer } from "@/components/BingeExplainer";
import { dayLabel, formatDuration } from "../../lib/wrapped-format";
import { COUNTDOWN_MAX } from "../../lib/story-countdown";
import { bingeTeaser, countdownTeaser, playsLabel } from "../../lib/story-copy";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { DisplayNumber } from "../story/DisplayNumber";
import { DuotonePoster } from "../story/DuotonePoster";
import { CountdownList, countdownTopBeat } from "../story/CountdownList";
import { BODY, LEAD, MUTED } from "../story/type";

/** Top shows / top movies: #5 → #2 count down, then #1 owns the slide. */
export function TopTitlesCard({ titles, noun }: { titles: WrappedTitle[]; noun: "show" | "movie" }) {
    const count = Math.min(titles.length, COUNTDOWN_MAX);
    if (count === 0) return null;
    const items = titles.map((t) => ({
        key: t.mediaId,
        title: t.title,
        meta: `${formatDuration(t.seconds)} · ${playsLabel(t.plays)}`,
        thumb: t.thumb,
    }));
    return (
        <Slide>
            <Teaser until={countdownTopBeat(count)}>{countdownTeaser(count, noun)}</Teaser>
            <CountdownList items={items} topLead={`Your number one ${noun}`} />
        </Slide>
    );
}

export function BingeCard({ binge }: { binge: NonNullable<WrappedData["longestBinge"]> }) {
    const date = new Date(binge.startedAt);
    const dateKey = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    return (
        <Slide backdrop={<DuotonePoster thumb={binge.thumb} variant="backdrop" />}>
            <Teaser>{bingeTeaser(binge.startedAt)}</Teaser>
            <Payoff className="mt-auto">
                <Display text={binge.showTitle} as="h2" className="line-clamp-3" />
                <p className="mt-4 flex items-baseline gap-3">
                    <DisplayNumber value={binge.episodes} size="lg" className="inline-block pb-0" />
                    <span className={LEAD}>episodes in a row</span>
                </p>
                <p className={clsx("mt-2", BODY, MUTED)}>
                    {dayLabel(dateKey)} · {formatDuration(binge.seconds)}
                </p>
            </Payoff>
            <BingeExplainer variant="inline" className="mt-6 text-[clamp(12px,3.3cqw,15px)]! text-[color:var(--story-muted)]!" />
        </Slide>
    );
}
