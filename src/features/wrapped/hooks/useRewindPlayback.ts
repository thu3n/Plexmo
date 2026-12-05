"use client";

import { useCallback, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** `/wrapped?play=1` opens the story straight away (e.g. from a notification or the dashboard). */
export const PLAY_PARAM = "play";

/**
 * Open/close state for the story player. Closing drops ?play=1 so a reload
 * lands on the page, and hands focus back to the Play button.
 */
export function useRewindPlayback() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const requested = searchParams.get(PLAY_PARAM) === "1";
    const [open, setOpen] = useState(false);
    const playButtonRef = useRef<HTMLButtonElement>(null);

    const play = useCallback(() => setOpen(true), []);

    const close = useCallback(() => {
        setOpen(false);
        if (requested) {
            const rest = new URLSearchParams(searchParams.toString());
            rest.delete(PLAY_PARAM);
            const qs = rest.toString();
            router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        }
        // After the player unmounts and restores its own focus.
        requestAnimationFrame(() => playButtonRef.current?.focus());
    }, [pathname, requested, router, searchParams]);

    return { playing: open || requested, play, close, playButtonRef };
}
