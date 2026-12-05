import clsx from "clsx";
import type { ReactNode } from "react";
import { useSlide } from "./story-context";
import { LEAD, MUTED, TEASE } from "./type";

/**
 * Beat one: a short sentence alone in the middle of the slide. Once the
 * payoff lands it shrinks to a lead line above it (two renderings crossfade,
 * so layout never jumps; screen readers get the lead line only).
 */
export function Teaser({
    children,
    until = Number.POSITIVE_INFINITY,
    className,
}: {
    children: ReactNode;
    /** The lead line steps aside from this beat on (e.g. when #1 takes the whole slide). */
    until?: number;
    className?: string;
}) {
    const { beat, animate } = useSlide();
    const teasing = beat === 0;
    const leadShown = !teasing && beat < until;
    const fade = animate ? "transition-opacity duration-500 ease-out" : "";
    return (
        <>
            <p
                aria-hidden
                className={clsx(
                    "pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-balance",
                    TEASE,
                    fade,
                    teasing ? "opacity-100" : "opacity-0",
                )}
            >
                {children}
            </p>
            <p className={clsx("text-balance", LEAD, MUTED, fade, leadShown ? "opacity-100" : "opacity-0", className)}>{children}</p>
        </>
    );
}
