import clsx from "clsx";
import type { ReactNode } from "react";
import { useSlide } from "./story-context";

/**
 * The reveal. Hidden (but holding its space) until beat `from`, then slams
 * in from 1.15× scale. Without animation it is simply there.
 */
export function Payoff({ children, from = 1, className }: { children: ReactNode; from?: number; className?: string }) {
    const { beat, animate } = useSlide();
    const shown = beat >= from;
    return (
        <div aria-hidden={!shown} className={clsx(className, shown ? animate && "story-slam" : "invisible opacity-0")}>
            {children}
        </div>
    );
}
