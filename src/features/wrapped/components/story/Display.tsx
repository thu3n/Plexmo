import clsx from "clsx";
import type { ReactNode } from "react";
import { DISPLAY_SIZE, displaySizeFor, type DisplaySize } from "../../lib/story-countdown";

/** Giant display type in the story face. Size defaults to what the text's length allows. */
export function Display({
    children,
    text,
    size,
    as: Tag = "p",
    className,
}: {
    children?: ReactNode;
    /** The string shown, used to pick a size when `size` is not given. */
    text: string;
    size?: DisplaySize;
    as?: "p" | "h2" | "span";
    className?: string;
}) {
    return (
        <Tag className={clsx("story-display break-words font-black leading-[0.95]", DISPLAY_SIZE[size ?? displaySizeFor(text)], className)}>
            {children ?? text}
        </Tag>
    );
}
