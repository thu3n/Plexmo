import clsx from "clsx";
import type { WrappedPersonality } from "@/lib/stats/wrapped-personality";
import { BingeExplainer } from "@/components/BingeExplainer";
import { personalityCopy } from "../../lib/personality-copy";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { BODY, LEAD, MUTED } from "../story/type";

/** The climax: a long teaser, then the year's archetype enormous. */
export function PersonalityCard({ personality }: { personality: WrappedPersonality }) {
    const copy = personalityCopy(personality.id);
    const secondary = personality.secondary ? personalityCopy(personality.secondary) : null;
    const mentionsBinge = personality.id === "binge_machine" || personality.secondary === "binge_machine";

    return (
        <Slide>
            <Teaser>We&apos;ve watched you watch. You are…</Teaser>
            <Payoff className="mt-auto">
                <Display text={copy.name} as="h2" />
                <p className={clsx("mt-4", LEAD)}>{copy.blurb}</p>
                {secondary && (
                    <p className={clsx("mt-5", BODY, MUTED)}>
                        With a touch of <span className="font-semibold text-[color:var(--story-fg)]">{secondary.name}</span>.
                    </p>
                )}
                {mentionsBinge && <BingeExplainer variant="inline" className="mt-5 text-[clamp(12px,3.3cqw,15px)]! text-[color:var(--story-muted)]!" />}
            </Payoff>
        </Slide>
    );
}
