import clsx from "clsx";
import type { WrappedData, WrappedTitle } from "@/lib/stats/wrapped";
import { longDateLabel, shareLabel } from "../../lib/rewind-format";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { DisplayNumber } from "../story/DisplayNumber";
import { DuotonePoster } from "../story/DuotonePoster";
import { PosterStrip, TitleRows } from "../story/TitleRows";
import { BODY, LEAD, MUTED } from "../story/type";

export function FirstPlayCard({ firstPlay }: { firstPlay: NonNullable<WrappedData["firstPlay"]> }) {
    return (
        <Slide backdrop={<DuotonePoster thumb={firstPlay.thumb} variant="full" />}>
            <Teaser>Remember where it all started?</Teaser>
            <Payoff className="mt-auto">
                <p className={clsx(LEAD, MUTED)}>The first thing you ever watched here</p>
                <Display text={firstPlay.title} as="h2" className="mt-2 line-clamp-4" />
                <p className={clsx("mt-3 font-semibold", BODY)}>{longDateLabel(firstPlay.startTime)}</p>
            </Payoff>
        </Slide>
    );
}

export function DiscoveriesCard({ discoveries }: { discoveries: WrappedData["discoveries"] }) {
    return (
        <Slide>
            <Teaser>You tried something new.</Teaser>
            <Payoff className="my-auto">
                <DisplayNumber value={discoveries.count} />
                <p className={clsx("mt-1", LEAD)}>
                    {discoveries.count === 1 ? "title" : "titles"} you watched for the very first time.
                </p>
                <PosterStrip titles={discoveries.titles} className="mt-6" />
            </Payoff>
        </Slide>
    );
}

export function OnlyYouCard({ titles }: { titles: WrappedTitle[] }) {
    return (
        <Slide>
            <Teaser>Some things were just for you.</Teaser>
            <Payoff className="mt-auto">
                <Display text="Only you" size="lg" as="h2" />
                <p className={clsx("mt-3", BODY)}>Nobody else on the server watched these. Your own little corner of the library.</p>
                <TitleRows titles={titles} className="mt-6" />
            </Payoff>
        </Slide>
    );
}

export function DecadeCard({ decade }: { decade: NonNullable<WrappedData["favouriteDecade"]> }) {
    return (
        <Slide>
            <Teaser>Your watchlist had a time machine.</Teaser>
            <Payoff className="mt-auto">
                <p className={LEAD}>You lived in the</p>
                <Display text={`${decade.decade}s`} size="xl" as="h2" />
                <p className={clsx("mt-3", BODY)}>{shareLabel(decade.share)} of your plays were released then.</p>
                <PosterStrip titles={decade.titles} className="mt-6" />
            </Payoff>
        </Slide>
    );
}
