import type { WrappedData, WrappedTitle } from "@/lib/stats/wrapped";
import { longDateLabel, shareLabel } from "../../lib/rewind-format";
import { BigNumber, Poster, StoryCard } from "./StoryCard";

const MAX_LISTED = 4;

/** Compact poster rows shared by the discovery-style cards. */
function TitleRows({ titles }: { titles: WrappedTitle[] }) {
    return (
        <ul className="space-y-2">
            {titles.slice(0, MAX_LISTED).map((t) => (
                <li key={t.mediaId} className="flex items-center gap-3">
                    <Poster thumb={t.thumb} size="sm" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-white">{t.title}</p>
                        {t.year && <p className="text-[11px] text-white/50">{t.year}</p>}
                    </div>
                </li>
            ))}
        </ul>
    );
}

export function FirstPlayCard({ firstPlay }: { firstPlay: NonNullable<WrappedData["firstPlay"]> }) {
    return (
        <StoryCard eyebrow="Where it all started" tone="amber">
            <div className="flex flex-1 flex-col items-center justify-center text-center">
                <Poster thumb={firstPlay.thumb} size="lg" />
                <p className="mt-6 text-sm text-white/60">The first thing you ever watched here</p>
                <p className="mt-1 line-clamp-2 text-2xl font-bold text-white">{firstPlay.title}</p>
                <p className="mt-3 text-sm text-amber-300">{longDateLabel(firstPlay.startTime)}</p>
            </div>
        </StoryCard>
    );
}

export function DiscoveriesCard({ discoveries }: { discoveries: WrappedData["discoveries"] }) {
    return (
        <StoryCard eyebrow="New discoveries" tone="emerald">
            <p className="text-sm text-white/60">You tried something new</p>
            <div className="mt-2">
                <BigNumber value={discoveries.count.toLocaleString("en-US")} unit={discoveries.count === 1 ? "title" : "titles"} />
            </div>
            <p className="mt-3 text-sm text-white/70">watched for the very first time.</p>
            <div className="mt-auto">
                <TitleRows titles={discoveries.titles} />
            </div>
        </StoryCard>
    );
}

export function OnlyYouCard({ titles }: { titles: WrappedTitle[] }) {
    return (
        <StoryCard eyebrow="Only you" tone="rose">
            <p className="text-2xl font-bold leading-tight text-white">Nobody else on the server watched these.</p>
            <p className="mt-2 text-sm text-white/60">Your own little corner of the library.</p>
            <div className="mt-auto">
                <TitleRows titles={titles} />
            </div>
        </StoryCard>
    );
}

export function DecadeCard({ decade }: { decade: NonNullable<WrappedData["favouriteDecade"]> }) {
    return (
        <StoryCard eyebrow="Favourite decade" tone="violet">
            <p className="text-sm text-white/60">You kept going back to the</p>
            <div className="mt-2">
                <BigNumber value={`${decade.decade}s`} />
            </div>
            <p className="mt-3 text-sm text-white/70">
                <span className="font-semibold text-amber-300">{shareLabel(decade.share)}</span> of your plays were released then.
            </p>
            <div className="mt-auto">
                <TitleRows titles={decade.titles} />
            </div>
        </StoryCard>
    );
}
