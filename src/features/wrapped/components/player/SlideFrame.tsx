import { useMemo, type ReactNode } from "react";
import type { FieldName } from "../../lib/story-fields";
import { FINAL_BEAT, SlideContext, type SlideState } from "../story/story-context";

/**
 * Hosts one slide on the stage. Only the current slide (position 0) shows;
 * its neighbours stay mounted but hidden — the one behind already revealed
 * (going back lands on its payoff), the one ahead waiting on its teaser.
 */
export function SlideFrame({
    position,
    beat,
    animate,
    field,
    children,
}: {
    /** Index relative to the current slide. */
    position: number;
    beat: number;
    animate: boolean;
    field: FieldName;
    children: ReactNode;
}) {
    const current = position === 0;
    const slideBeat = current ? beat : position < 0 || !animate ? FINAL_BEAT : 0;
    const state = useMemo<SlideState>(() => ({ beat: slideBeat, active: current, animate, field }), [slideBeat, current, animate, field]);
    return (
        <div className="absolute inset-0" hidden={!current}>
            <SlideContext.Provider value={state}>{children}</SlideContext.Provider>
        </div>
    );
}
