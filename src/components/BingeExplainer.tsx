"use client";

import { useId, useState } from "react";
import clsx from "clsx";
import { Info } from "lucide-react";
import { BINGE_DEFINITION } from "@/lib/binge-copy";

/**
 * Explains what counts as a binge wherever the word appears. `inline` always
 * shows the sentence; `toggle` is a small ⓘ button that reveals it.
 */
export function BingeExplainer({ variant = "toggle", className }: { variant?: "inline" | "toggle"; className?: string }) {
    const [open, setOpen] = useState(false);
    const id = useId();

    if (variant === "inline") {
        return <p className={clsx("text-[11px] leading-snug text-white/45", className)}>{BINGE_DEFINITION}</p>;
    }

    return (
        <span className={clsx("inline", className)}>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                aria-label="What counts as a binge?"
                onClick={() => setOpen((o) => !o)}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full align-middle text-white/45 transition-colors hover:text-white/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500"
            >
                <Info className="h-3.5 w-3.5" aria-hidden />
            </button>
            <span id={id} hidden={!open} className="mt-1 block text-[11px] leading-snug text-white/60">
                {BINGE_DEFINITION}
            </span>
        </span>
    );
}
