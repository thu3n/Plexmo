"use client";

import { useState } from "react";
import clsx from "clsx";
import type { WrappedPersonality } from "@/lib/stats/wrapped-personality";
import { BingeExplainer } from "@/components/BingeExplainer";
import { personalityCopy } from "../../lib/personality-copy";
import { StoryCard } from "./StoryCard";

/** The year's archetype, hidden behind a tap so the reveal is the moment. */
export function PersonalityCard({ personality }: { personality: WrappedPersonality }) {
    const [revealed, setRevealed] = useState(false);
    const copy = personalityCopy(personality.id);
    const secondary = personality.secondary ? personalityCopy(personality.secondary) : null;
    const mentionsBinge = personality.id === "binge_machine" || personality.secondary === "binge_machine";

    return (
        <StoryCard eyebrow="Your viewing personality" tone="violet">
            <div className="flex flex-1 flex-col items-center justify-center text-center">
                {!revealed && (
                    <button
                        type="button"
                        onClick={() => setRevealed(true)}
                        className="rounded-full border border-amber-400/30 bg-amber-400/10 px-6 py-3 text-sm font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
                    >
                        Tap to reveal
                    </button>
                )}
                <div
                    aria-hidden={!revealed}
                    className={clsx(
                        "transition-opacity duration-700 motion-reduce:transition-none",
                        revealed ? "opacity-100" : "pointer-events-none h-0 overflow-hidden opacity-0",
                    )}
                >
                    <p className="text-sm text-white/60">This year you were</p>
                    <p className="mt-2 text-4xl font-bold tracking-tight text-amber-300">{copy.name}</p>
                    <p className="mt-4 text-base text-white/80">{copy.blurb}</p>
                    {secondary && (
                        <p className="mt-6 text-xs text-white/50">
                            With a touch of <span className="font-semibold text-white/80">{secondary.name}</span>.
                        </p>
                    )}
                    {mentionsBinge && <BingeExplainer variant="inline" className="mt-4" />}
                </div>
            </div>
        </StoryCard>
    );
}
