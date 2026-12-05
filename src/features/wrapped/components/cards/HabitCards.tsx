import type { WrappedData } from "@/lib/stats/wrapped";
import { formatDuration, normalize } from "../../lib/wrapped-format";
import { WEEKDAY_INITIALS, WEEKDAY_NAMES, shortDayLabel } from "../../lib/rewind-format";
import { BigNumber, MiniBars, StoryCard } from "./StoryCard";

export function StreakCard({ streak }: { streak: NonNullable<WrappedData["longestStreak"]> }) {
    return (
        <StoryCard eyebrow="On a roll" tone="emerald">
            <p className="text-sm text-white/60">Your longest streak</p>
            <div className="mt-2">
                <BigNumber value={streak.days.toLocaleString("en-US")} unit="days in a row" />
            </div>
            <p className="mt-4 text-sm text-white/70">
                You pressed play every single day from{" "}
                <span className="font-semibold text-amber-300">{shortDayLabel(streak.start)}</span> to{" "}
                <span className="font-semibold text-amber-300">{shortDayLabel(streak.end)}</span>.
            </p>
            <p className="mt-auto text-xs text-white/40">Days count in your local time.</p>
        </StoryCard>
    );
}

export function WeekdayCard({ weekday }: { weekday: WrappedData["weekday"] }) {
    const max = Math.max(...weekday.seconds);
    const peak = max > 0 ? weekday.seconds.indexOf(max) : weekday.plays.indexOf(Math.max(...weekday.plays));
    return (
        <StoryCard eyebrow="Your week" tone="sky">
            <p className="text-sm text-white/60">Your favourite day to watch</p>
            <p className="mt-1 text-4xl font-bold tracking-tight text-white">{WEEKDAY_NAMES[peak]}s</p>
            {max > 0 && <p className="mt-2 text-sm text-white/65">{formatDuration(weekday.seconds[peak])} of watching across the year.</p>}
            <div className="mt-auto">
                <MiniBars
                    values={normalize(max > 0 ? weekday.seconds : weekday.plays)}
                    highlight={peak}
                    labels={WEEKDAY_INITIALS.map((text, index) => ({ index, text }))}
                />
            </div>
        </StoryCard>
    );
}
