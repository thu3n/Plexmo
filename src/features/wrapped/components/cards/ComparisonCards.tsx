import clsx from "clsx";
import type { WrappedYoY } from "@/lib/stats/wrapped-history";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";
import { formatWrappedHours } from "../../lib/wrapped-format";
import { formatDeltaPct, yoyBasisLabel } from "../../lib/rewind-format";
import { BigNumber, Poster, StoryCard } from "./StoryCard";

type YoYWithDelta = WrappedYoY & { deltaPct: number };

/** Small "+23% vs 2025" pill for the Time card. */
export function YoYChip({ yoy, year }: { yoy: YoYWithDelta; year: number }) {
    return (
        <span
            className={clsx(
                "inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium ring-1",
                yoy.deltaPct >= 0 ? "bg-emerald-400/15 text-emerald-200 ring-emerald-400/25" : "bg-white/[0.06] text-white/70 ring-white/10",
            )}
        >
            {formatDeltaPct(yoy.deltaPct)} vs {yoyBasisLabel(yoy, year)}
        </span>
    );
}

export function YoYCard({ yoy, year }: { yoy: YoYWithDelta; year: number }) {
    const prev = formatWrappedHours(yoy.prevSeconds);
    const more = yoy.deltaPct >= 0;
    return (
        <StoryCard eyebrow="Versus last year" tone="sky">
            <p className="text-sm text-white/60">Compared with {yoyBasisLabel(yoy, year)}</p>
            <div className="mt-2">
                <BigNumber value={formatDeltaPct(yoy.deltaPct)} />
            </div>
            <p className="mt-3 text-sm text-white/70">
                {more ? "more" : "less"} watch time than the {prev.value} {prev.unit} you clocked back then.
            </p>
            <p className="mt-auto text-xs text-white/40">
                {yoy.basis === "ytd" ? "The year isn't over, so both years are compared up to today's date." : "Full year against full year."}
            </p>
        </StoryCard>
    );
}

/** The scope's whole year — collective numbers only, never other viewers' names. */
export function ServerYearCard({ summary }: { summary: WrappedServerSummary }) {
    const hours = formatWrappedHours(summary.seconds);
    return (
        <StoryCard eyebrow="The server's year" tone="emerald">
            <p className="text-sm text-white/60">Together, {summary.activeUsers.toLocaleString("en-US")} viewers watched</p>
            <div className="mt-2">
                <BigNumber value={hours.value} unit={hours.unit} />
            </div>
            <p className="mt-3 text-sm text-white/70">
                Your share: <span className="font-semibold text-amber-300">{summary.userSharePct}%</span>
            </p>
            {summary.topTitle && (
                <div className="mt-auto flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.04] p-3">
                    <Poster thumb={summary.topTitle.thumb} size="sm" />
                    <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wide text-white/45">Most watched on the server</p>
                        <p className="truncate text-sm font-semibold text-white">{summary.topTitle.title}</p>
                    </div>
                </div>
            )}
        </StoryCard>
    );
}
