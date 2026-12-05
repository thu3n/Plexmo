"use client";

import { RotateCcw, X } from "lucide-react";
import clsx from "clsx";
import type { WrappedData } from "@/lib/stats/wrapped";
import { summaryFromWrapped } from "../../lib/summary-model";
import { SummaryView } from "../summary/SummaryView";
import { SummaryFacts } from "../summary/SummaryFacts";
import { SECONDARY_ACTION, SummaryActions } from "../summary/SummaryActions";
import { Slide } from "../story/Slide";
import { Display } from "../story/Display";
import { useStoryActions } from "../story/story-context";
import { LEAD, MUTED } from "../story/type";

type SummaryProps = {
    data: WrappedData;
    /** Public share links are on for this server and this is the caller's own Rewind. */
    sharing?: boolean;
    serverId?: string | null;
};

function SummaryBody({ data }: { data: WrappedData }) {
    if (data.totals.seconds <= 0) {
        return (
            <>
                <p className="text-2xl font-bold leading-tight text-white">Your {data.year} story is still unwritten.</p>
                <p className="mt-3 text-sm text-white/70">Press play on something good and come back. Your Rewind fills in as you watch.</p>
            </>
        );
    }
    return <SummaryView model={summaryFromWrapped(data)} compact />;
}

/** The year at a glance on the /wrapped landing, so sharing never requires playing the story. */
export function SummaryCard({ data, sharing = false, serverId = null }: SummaryProps) {
    return (
        <article className="mx-auto w-full max-w-[380px] rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <p className="mb-3 text-base font-semibold text-white/90">Your {data.year} at a glance</p>
            <SummaryBody data={data} />
            <div className="mt-5">
                <SummaryActions data={data} sharing={sharing} serverId={serverId} />
            </div>
        </article>
    );
}

/** The story's last slide: thanks, the year at a glance, share actions, replay and close. */
export function SummarySlide({ data, sharing = false, serverId = null }: SummaryProps) {
    const { restart, close } = useStoryActions();
    return (
        <Slide className="gap-4">
            <div data-story-interactive className="min-h-0 flex-1 touch-pan-y overflow-y-auto [scrollbar-width:none]">
                <Display text={`That was ${data.year}.`} size="md" as="h2" />
                <p className={clsx("mt-2", LEAD, MUTED)}>Thanks for watching, {data.userName}.</p>
                <div className="mt-5">
                    {data.totals.seconds > 0 ? <SummaryFacts model={summaryFromWrapped(data)} /> : <SummaryBody data={data} />}
                </div>
            </div>
            <SummaryActions data={data} sharing={sharing} serverId={serverId} />
            <div className="flex gap-2">
                <button type="button" onClick={restart} className={SECONDARY_ACTION}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Watch again
                </button>
                <button type="button" onClick={close} className={SECONDARY_ACTION}>
                    <X className="h-3.5 w-3.5" aria-hidden />
                    Close
                </button>
            </div>
        </Slide>
    );
}
