import clsx from "clsx";
import type { WrappedYoY } from "@/lib/stats/wrapped-history";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";
import { formatWrappedHours, wrappedHoursCount } from "../../lib/wrapped-format";
import { formatDeltaPct, yoyBasisLabel } from "../../lib/rewind-format";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { DisplayNumber } from "../story/DisplayNumber";
import { DuotonePoster } from "../story/DuotonePoster";
import { BODY, CHIP, LEAD, MUTED, SMALL } from "../story/type";

type YoYWithDelta = WrappedYoY & { deltaPct: number };

/** Small "+23% vs 2025" pill for the Time slide. */
export function YoYChip({ yoy, year, className }: { yoy: YoYWithDelta; year: number; className?: string }) {
    return (
        <span className={clsx(CHIP, SMALL, className)}>
            {formatDeltaPct(yoy.deltaPct)} vs {yoyBasisLabel(yoy, year)}
        </span>
    );
}

export function YoYCard({ yoy, year }: { yoy: YoYWithDelta; year: number }) {
    const prev = formatWrappedHours(yoy.prevSeconds);
    const more = yoy.deltaPct >= 0;
    return (
        <Slide>
            <Teaser>How did this year stack up?</Teaser>
            <Payoff className="my-auto">
                <Display text={formatDeltaPct(yoy.deltaPct)} size="xl" as="h2" />
                <p className={clsx("mt-2", LEAD)}>
                    {more ? "more" : "less"} watch time than {yoyBasisLabel(yoy, year)}.
                </p>
                <p className={clsx("mt-4", BODY)}>Back then you clocked {prev.value} {prev.unit}.</p>
                <p className={clsx("mt-6", SMALL, MUTED)}>
                    {yoy.basis === "ytd" ? "The year isn't over, so both years are compared up to today's date." : "Full year against full year."}
                </p>
            </Payoff>
        </Slide>
    );
}

/** The scope's whole year — collective numbers only, never other viewers' names. */
export function ServerYearCard({ summary }: { summary: WrappedServerSummary }) {
    const hours = wrappedHoursCount(summary.seconds);
    return (
        <Slide>
            <Teaser>You weren&apos;t watching alone.</Teaser>
            <Payoff className="my-auto">
                <DisplayNumber value={hours.value} />
                <p className={clsx("mt-1", LEAD)}>
                    {hours.unit} watched by {summary.activeUsers.toLocaleString("en-US")} viewers together.
                </p>
                <p className={clsx("mt-4", BODY)}>
                    Your share: <span className="font-semibold">{summary.userSharePct}%</span>
                </p>
                {summary.topTitle && (
                    <div className="mt-6 flex items-center gap-3">
                        <DuotonePoster thumb={summary.topTitle.thumb} variant="tile" className="h-[18cqw] w-[12cqw]" />
                        <div className="min-w-0">
                            <p className={clsx(SMALL, MUTED)}>Most watched on the server</p>
                            <p className={clsx("truncate font-semibold", BODY)}>{summary.topTitle.title}</p>
                        </div>
                    </div>
                )}
            </Payoff>
        </Slide>
    );
}
