import clsx from "clsx";
import type { WrappedData } from "@/lib/stats/wrapped";
import { dayLabel, formatDuration, hourLabel, hourPersona, hoursInDays, monthName, normalize, rankLabel, wrappedHoursCount } from "../../lib/wrapped-format";
import { MIN_RANKED_PLAYS } from "../../lib/story-cards";
import { playsLabel } from "../../lib/story-copy";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { DisplayNumber } from "../story/DisplayNumber";
import { GrowBars } from "../story/GrowBars";
import { BODY, CHIP, LEAD, MUTED, SMALL } from "../story/type";
import { YoYChip } from "./ComparisonCards";

const HOUR_TICKS = [0, 6, 12, 18];

export function IntroCard({ data }: { data: WrappedData }) {
    const rank = rankLabel(data.rank);
    const empty = data.totals.seconds <= 0;
    const { plays, activeDays, titles } = data.totals;
    return (
        <Slide>
            <Teaser>{empty ? `Nothing played in ${data.year} yet, ${data.userName}.` : `${data.userName}, your ${data.year} on Plex is ready.`}</Teaser>
            <Payoff className="mt-auto">
                <Display text={String(data.year)} size="hero" as="h2" />
                <p className={clsx("mt-4", BODY)}>
                    {empty
                        ? "Press play on something good and come back."
                        : `${playsLabel(plays)} across ${activeDays} days, ${titles.toLocaleString("en-US")} different titles.`}
                </p>
                {rank && <span className={clsx("mt-4", CHIP, SMALL)}>{rank} by watch time</span>}
            </Payoff>
        </Slide>
    );
}

export function TimeCard({ data }: { data: WrappedData }) {
    const { value, unit } = wrappedHoursCount(data.totals.seconds);
    const days = hoursInDays(data.totals.seconds);
    const peak = data.busiestMonth;
    const deltaPct = data.yoy?.deltaPct;
    // Thin years skip comparisons (story-cards.ts), the chip included.
    const yoy = data.yoy && deltaPct != null && data.totals.plays >= MIN_RANKED_PLAYS ? { ...data.yoy, deltaPct } : null;
    return (
        <Slide>
            <Teaser>You pressed play a lot this year.</Teaser>
            <Payoff className="my-auto">
                <DisplayNumber value={value} />
                <p className={clsx("mt-1", LEAD)}>{unit} of watching</p>
                {days && <p className={clsx("mt-4", BODY)}>That&apos;s {days} of screen time.</p>}
                {yoy && <YoYChip yoy={yoy} year={data.year} className="mt-4" />}
                {peak && (
                    <p className={clsx("mt-6", SMALL, MUTED)}>
                        {monthName(peak.month)} was your biggest month ({formatDuration(peak.seconds)}).
                    </p>
                )}
            </Payoff>
        </Slide>
    );
}

export function RhythmCard({ data }: { data: WrappedData }) {
    const hour = data.favouriteHour;
    const day = data.busiestDay;
    if (!hour && day) {
        return (
            <Slide>
                <Teaser>One day stood out from the rest.</Teaser>
                <Payoff className="mt-auto">
                    <Display text={dayLabel(day.date)} as="h2" />
                    <p className={clsx("mt-4", BODY)}>
                        {formatDuration(day.seconds)} across {playsLabel(day.plays)}.
                    </p>
                </Payoff>
            </Slide>
        );
    }
    if (!hour) return null;
    const persona = hourPersona(hour.hour);
    return (
        <Slide>
            <Teaser>Your clock had a favourite hour.</Teaser>
            <Payoff className="mt-auto">
                <Display text={persona.name} as="h2" />
                <p className={clsx("mt-3", BODY)}>{persona.blurb} Most plays start around {hourLabel(hour.hour)}.</p>
                <GrowBars
                    className="mt-6"
                    values={normalize(data.hourlyPlays)}
                    highlight={hour.hour}
                    labels={HOUR_TICKS.map((i) => ({ index: i, text: hourLabel(i) }))}
                />
                {day && (
                    <p className={clsx("mt-5", SMALL, MUTED)}>
                        Biggest day: {dayLabel(day.date)}, {formatDuration(day.seconds)} across {playsLabel(day.plays)}.
                    </p>
                )}
            </Payoff>
        </Slide>
    );
}
