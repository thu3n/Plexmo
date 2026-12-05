import type { RefObject } from "react";
import clsx from "clsx";
import { Play } from "lucide-react";
import { storyDisplayFont } from "../lib/story-font";

/** The /wrapped landing headline and the one button that starts the story. */
export function RewindHero({
    year,
    name,
    own,
    empty,
    playButtonRef,
    onPlay,
}: {
    year: number;
    name: string;
    /** The viewer's own Rewind ("Your") or an owner looking at someone else's. */
    own: boolean;
    empty: boolean;
    playButtonRef: RefObject<HTMLButtonElement | null>;
    onPlay: () => void;
}) {
    const whose = own ? "Your" : `${name}'s`;
    return (
        <section className={clsx(storyDisplayFont.variable, "mx-auto flex max-w-[420px] flex-col items-center text-center")}>
            <h1 className="story-display text-[clamp(64px,22vw,128px)] font-black text-white">
                <span className="block break-words">{whose}</span>
                <span className="block text-amber-400">{year}</span>
                <span className="block">Rewind</span>
            </h1>
            <p className="mt-5 max-w-[30ch] text-sm text-white/70">
                {empty
                    ? `Nothing played in ${year} yet. The story fills in as you watch.`
                    : `${own ? "Your" : "Their"} year on Plex, one slide at a time. Tap to move on, hold to pause.`}
            </p>
            <button
                ref={playButtonRef}
                type="button"
                onClick={onPlay}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-400 px-7 py-3.5 text-base font-semibold text-black transition-colors hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400"
            >
                <Play className="h-5 w-5 fill-current" aria-hidden />
                {own ? "Play your Rewind" : `Play ${name}'s Rewind`}
            </button>
        </section>
    );
}
