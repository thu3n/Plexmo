"use client";

import clsx from "clsx";
import { DISPLAY_SIZE, numberSizeFor, type DisplaySize } from "../../lib/story-countdown";
import { COUNT_UP_MS } from "../../lib/story-timing";
import { useCountUp } from "../../hooks/useCountUp";
import { useSlide } from "./story-context";

const WEIGHT_FROM = 300;
const WEIGHT_TO = 900;

const plain = (n: number): string => n.toLocaleString("en-US");

/**
 * A giant number that counts up from zero when its beat lands, its weight
 * climbing from thin to black as it goes. Screen readers get the final value.
 */
export function DisplayNumber({
    value,
    format = plain,
    size,
    from = 1,
    className,
}: {
    value: number;
    format?: (n: number) => string;
    /** Defaults to what the formatted value's length allows. */
    size?: DisplaySize;
    from?: number;
    className?: string;
}) {
    const { beat, active, animate } = useSlide();
    const progress = useCountUp(animate, active && beat >= from, COUNT_UP_MS);
    const current = progress >= 1 ? value : Math.round(value * progress);
    return (
        <span
            className={clsx("story-display block pb-[0.08em] tabular-nums", DISPLAY_SIZE[size ?? numberSizeFor(format(value))], className)}
            style={{ fontWeight: Math.round(WEIGHT_FROM + (WEIGHT_TO - WEIGHT_FROM) * progress) }}
        >
            <span aria-hidden>{format(current)}</span>
            <span className="sr-only">{format(value)}</span>
        </span>
    );
}
