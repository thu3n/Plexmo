"use client";

import { useState } from "react";
import clsx from "clsx";
import type { ThumbRef } from "@/lib/stats/media-thumbs";
import { buildThumbUrl } from "@/features/stats/lib/top-media-list";
import { STORY_FIELDS } from "../../lib/story-fields";
import { useSlide } from "./story-context";

/**
 * The story's signature: poster art pressed into the field colour. Grayscale
 * plus a blend mode (multiply into light fields, screen into dark ones) — no
 * blur, which is the iOS perf trap noted in src/app/page.tsx.
 */
const VARIANTS = {
    /** Fills the slide behind a #1 title; a field-colour scrim keeps the text legible. No z-index on the
     * wrapper: it would isolate the blend from the field colour it must mix with. */
    full: { px: { w: 720, h: 1080 }, opacity: 0.6, box: "absolute inset-0 h-full w-full" },
    /** Sits behind the upper part of a slide. */
    backdrop: { px: { w: 540, h: 810 }, opacity: 0.4, box: "absolute inset-x-0 top-0 h-[68%] w-full" },
    /** Small poster in a row or strip. */
    tile: { px: { w: 120, h: 180 }, opacity: 0.95, box: "h-full w-full" },
} as const;

export type PosterVariant = keyof typeof VARIANTS;

export function DuotonePoster({
    thumb,
    variant,
    from = 1,
    className,
}: {
    thumb: ThumbRef | null;
    variant: PosterVariant;
    /** The beat at which the poster fades in. */
    from?: number;
    className?: string;
}) {
    const { field, beat, animate } = useSlide();
    const [failed, setFailed] = useState(false);
    const { px, opacity, box } = VARIANTS[variant];
    const src = buildThumbUrl(thumb, px);
    const shown = beat >= from;
    const light = STORY_FIELDS[field].tone === "light";
    const fullBleed = variant !== "tile";

    const img = src && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={src}
            alt=""
            onError={() => setFailed(true)}
            className={clsx(
                box,
                "object-cover grayscale contrast-125",
                light ? "mix-blend-multiply" : "mix-blend-screen",
                animate && "transition-opacity duration-1000 ease-out",
            )}
            style={{ opacity: shown ? opacity : 0 }}
        />
    );

    if (!fullBleed) {
        return (
            <span
                aria-hidden
                className={clsx("block shrink-0 overflow-hidden rounded-md bg-[color-mix(in_srgb,var(--story-fg)_14%,var(--story-bg))]", className)}
            >
                {img}
            </span>
        );
    }
    return (
        <div aria-hidden className={clsx("pointer-events-none absolute inset-0", className)}>
            {img}
            <div className={clsx("absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--story-bg)] to-transparent", variant === "full" ? "h-[78%] from-40%" : "h-[60%] from-45%")} />
        </div>
    );
}
