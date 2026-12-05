"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { HOLD_DELAY_MS, SWIPE_CLOSE_PX } from "../lib/story-timing";

/** Controls inside a slide keep their own clicks; they never navigate the story. */
const INTERACTIVE = "button, a, input, select, textarea, label, [data-story-interactive]";

/**
 * True for presses the stage should ignore: on a control, or arriving from a
 * portal (an in-slide dialog renders outside the stage but React still
 * bubbles its events through it).
 */
const ignored = (e: PointerEvent<HTMLElement>): boolean => {
    const target = e.target as Element;
    return !e.currentTarget.contains(target) || !!target.closest(INTERACTIVE);
};

/** Left third of the stage goes back; the rest goes forward. */
const BACK_ZONE = 1 / 3;

type Press = { x: number; y: number; holding: boolean };

/**
 * Pointer grammar for the stage: tap zones, press-and-hold to pause, and a
 * downward swipe (touch/pen) to close.
 */
export function useStoryGestures({
    onBack,
    onForward,
    onClose,
    setHeld,
}: {
    onBack: () => void;
    onForward: () => void;
    onClose: () => void;
    setHeld: (held: boolean) => void;
}) {
    const press = useRef<Press | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
    };

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const end = () => {
        clearTimer();
        if (press.current?.holding) setHeld(false);
        press.current = null;
    };

    return {
        onPointerDown: (e: PointerEvent<HTMLElement>) => {
            if (e.button > 0 || ignored(e)) return;
            press.current = { x: e.clientX, y: e.clientY, holding: false };
            clearTimer();
            timer.current = setTimeout(() => {
                if (!press.current) return;
                press.current.holding = true;
                setHeld(true);
            }, HOLD_DELAY_MS);
        },
        onPointerUp: (e: PointerEvent<HTMLElement>) => {
            const start = press.current;
            if (!start) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            end();
            if (e.pointerType !== "mouse" && dy > SWIPE_CLOSE_PX && Math.abs(dx) < dy) return onClose();
            if (start.holding) return;
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width > 0 && e.clientX - rect.left < rect.width * BACK_ZONE) onBack();
            else onForward();
        },
        onPointerCancel: end,
    };
}
