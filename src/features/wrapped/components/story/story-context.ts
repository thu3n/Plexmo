"use client";

import { createContext, useContext, useEffect, useId } from "react";
import type { FieldName } from "../../lib/story-fields";

/**
 * What a slide needs from the player: which beat of its reveal is showing,
 * whether it is the current slide, whether to animate, and its field colour.
 * Outside the player (tests, the landing page) slides render fully revealed
 * and still.
 */
export type SlideState = {
    beat: number;
    active: boolean;
    animate: boolean;
    field: FieldName;
};

/** Larger than any slide's beat count: "everything revealed". */
export const FINAL_BEAT = Number.MAX_SAFE_INTEGER;

export const SlideContext = createContext<SlideState>({ beat: FINAL_BEAT, active: true, animate: false, field: "lateshow" });

export const useSlide = (): SlideState => useContext(SlideContext);

/** Player actions slides may call: pause while an in-slide dialog is open, replay, close. */
export type StoryActions = {
    setHold: (id: string, held: boolean) => void;
    restart: () => void;
    close: () => void;
};

const NOOP_ACTIONS: StoryActions = { setHold: () => {}, restart: () => {}, close: () => {} };

export const StoryActionsContext = createContext<StoryActions>(NOOP_ACTIONS);

export const useStoryActions = (): StoryActions => useContext(StoryActionsContext);

/** Pauses the story (timers and keys) while `held` — e.g. the taste consent dialog is open. */
export function useStoryHold(held: boolean): void {
    const id = useId();
    const { setHold } = useStoryActions();
    useEffect(() => {
        setHold(id, held);
        return () => setHold(id, false);
    }, [id, held, setHold]);
}
