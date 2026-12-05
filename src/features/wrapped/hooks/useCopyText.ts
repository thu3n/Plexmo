"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const COPIED_RESET_MS = 2000;

export type CopyState = "ok" | "failed" | null;

/**
 * Clipboard write with a visible outcome that resets after a moment. The
 * Clipboard API is missing on plain-HTTP LAN origins, so "failed" is a normal
 * outcome the caller must explain (e.g. "use the address bar" / select the text).
 */
export function useCopyText() {
    const [state, setState] = useState<CopyState>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const copy = useCallback(async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setState("ok");
        } catch {
            setState("failed");
        }
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setState(null), COPIED_RESET_MS);
    }, []);

    return { state, copy };
}
