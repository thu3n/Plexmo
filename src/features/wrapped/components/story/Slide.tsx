import clsx from "clsx";
import type { ReactNode } from "react";
import { fieldStyle } from "../../lib/story-fields";
import { useSlide } from "./story-context";

/**
 * One full-stage story slide on its flat field colour. `backdrop` (a duotone
 * poster) paints behind the content; the content column fills the slide so
 * the big teaser can centre itself on it. Neither layer takes a z-index: the
 * section is the only isolated group, so posters anywhere in the slide blend
 * with the field colour (DOM order keeps the content on top).
 */
export function Slide({
    children,
    backdrop,
    className,
}: {
    children: ReactNode;
    backdrop?: ReactNode;
    className?: string;
}) {
    const { field } = useSlide();
    return (
        <section
            className="relative isolate flex h-full min-h-[560px] w-full flex-col overflow-hidden bg-[var(--story-bg)] text-[color:var(--story-fg)]"
            style={fieldStyle(field)}
        >
            {backdrop}
            <div
                className={clsx(
                    "relative flex min-h-0 flex-1 flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-[calc(env(safe-area-inset-top)+76px)]",
                    className,
                )}
            >
                {children}
            </div>
        </section>
    );
}
