"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Space on one of these activates it; it must not also pause the story. */
const ACTIVATABLE = "button, a, input, select, textarea, [role='switch']";

type Keys = { onClose: () => void; onBack: () => void; onForward: () => void; onTogglePause: () => void };

/**
 * Full-screen dialog behaviour for the story player: focus moves in on open
 * and back out on close, Tab is trapped, the page behind stops scrolling,
 * and ←/→/Space/Esc drive the story. While `blocked` (an in-slide dialog
 * such as taste consent owns the keyboard) the player ignores keys and Tab.
 */
export function usePlayerDialog(ref: RefObject<HTMLElement | null>, blocked: boolean, keys: Keys): void {
    const keysRef = useRef(keys);
    const blockedRef = useRef(blocked);

    useEffect(() => {
        keysRef.current = keys;
        blockedRef.current = blocked;
    });

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        ref.current?.focus();
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const trapTab = (e: KeyboardEvent, root: HTMLElement) => {
            const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => !n.closest("[hidden]"));
            if (nodes.length === 0) return;
            const first = nodes[0];
            const last = nodes[nodes.length - 1];
            const outside = !root.contains(document.activeElement);
            if (e.shiftKey && (document.activeElement === first || document.activeElement === root || outside)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (document.activeElement === last || outside)) {
                e.preventDefault();
                first.focus();
            }
        };

        const onKeyDown = (e: KeyboardEvent) => {
            const root = ref.current;
            if (blockedRef.current || !root) return;
            const k = keysRef.current;
            if (e.key === "Tab") return trapTab(e, root);
            if (e.key === "Escape") {
                e.preventDefault();
                return k.onClose();
            }
            if (e.key === "ArrowLeft") return k.onBack();
            if (e.key === "ArrowRight") return k.onForward();
            if (e.key === " " && !(e.target as Element | null)?.closest?.(ACTIVATABLE)) {
                e.preventDefault();
                k.onTogglePause();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            document.body.style.overflow = prevOverflow;
            if (previouslyFocused && previouslyFocused !== document.body) previouslyFocused.focus?.();
        };
    }, [ref]);
}
