import clsx from "clsx";
import type { WrappedData } from "@/lib/stats/wrapped";
import { formatDuration, normalize } from "../../lib/wrapped-format";
import { WEEKDAY_INITIALS, WEEKDAY_NAMES, shortDayLabel } from "../../lib/rewind-format";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { DisplayNumber } from "../story/DisplayNumber";
import { GrowBars } from "../story/GrowBars";
import { BODY, LEAD, MUTED, SMALL } from "../story/type";

export function StreakCard({ streak }: { streak: NonNullable<WrappedData["longestStreak"]> }) {
    return (
        <Slide>
            <Teaser>You kept showing up.</Teaser>
            <Payoff className="my-auto">
                <DisplayNumber value={streak.days} />
                <p className={clsx("mt-1", LEAD)}>days in a row</p>
                <p className={clsx("mt-4", BODY)}>
                    Every single day from {shortDayLabel(streak.start)} to {shortDayLabel(streak.end)}.
                </p>
                <p className={clsx("mt-6", SMALL, MUTED)}>Days count in your local time.</p>
            </Payoff>
        </Slide>
    );
}

export function WeekdayCard({ weekday }: { weekday: WrappedData["weekday"] }) {
    const max = Math.max(...weekday.seconds);
    const peak = max > 0 ? weekday.seconds.indexOf(max) : weekday.plays.indexOf(Math.max(...weekday.plays));
    return (
        <Slide>
            <Teaser>Some days were made for watching.</Teaser>
            <Payoff className="mt-auto">
                <Display text={`${WEEKDAY_NAMES[peak]}s`} as="h2" />
                {max > 0 && <p className={clsx("mt-3", BODY)}>{formatDuration(weekday.seconds[peak])} of watching across the year.</p>}
                <GrowBars
                    className="mt-8"
                    values={normalize(max > 0 ? weekday.seconds : weekday.plays)}
                    highlight={peak}
                    labels={WEEKDAY_INITIALS.map((text, index) => ({ index, text }))}
                />
            </Payoff>
        </Slide>
    );
}
