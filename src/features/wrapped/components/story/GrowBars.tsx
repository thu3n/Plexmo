"use client";

import clsx from "clsx";
import { useSlide } from "./story-context";
import { MUTED, SMALL } from "./type";

const MIN_BAR = 0.04;

/**
 * A bar series that grows once when its slide's payoff lands, the winning
 * bar in full text colour and the rest faded into the field.
 */
export function GrowBars({
    values,
    highlight,
    labels,
    className,
}: {
    /** 0..1 heights. */
    values: number[];
    highlight: number | null;
    labels?: { index: number; text: string }[];
    className?: string;
}) {
    const { animate } = useSlide();
    return (
        <div aria-hidden className={className}>
            <div className="flex h-[30cqw] max-h-40 items-end gap-[1.2cqw]">
                {values.map((v, i) => (
                    <div
                        key={i}
                        className={clsx(
                            "flex-1 rounded-t-[1cqw]",
                            i === highlight ? "bg-[var(--story-fg)]" : "bg-[color-mix(in_srgb,var(--story-fg)_28%,transparent)]",
                            animate && "story-grow",
                        )}
                        style={{ height: `${Math.max(v, MIN_BAR) * 100}%` }}
                    />
                ))}
            </div>
            {labels && (
                <div className={clsx("relative mt-2 h-4", SMALL, MUTED)}>
                    {labels.map((l) => (
                        <span key={l.index} className="absolute -translate-x-1/2" style={{ left: `${((l.index + 0.5) / values.length) * 100}%` }}>
                            {l.text}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
