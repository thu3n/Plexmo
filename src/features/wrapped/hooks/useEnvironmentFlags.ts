"use client";

import { useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const motionQuery = (): MediaQueryList | null =>
    typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION_QUERY) : null;

const subscribeMotion = (onChange: () => void) => {
    const query = motionQuery();
    query?.addEventListener?.("change", onChange);
    return () => query?.removeEventListener?.("change", onChange);
};

/** Live `prefers-reduced-motion: reduce`; false on the server and where matchMedia is missing. */
export function useReducedMotion(): boolean {
    return useSyncExternalStore(subscribeMotion, () => motionQuery()?.matches ?? false, () => false);
}

const subscribeVisibility = (onChange: () => void) => {
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
};

/** True while the tab is in the background, so the story stops its clock. */
export function usePageHidden(): boolean {
    return useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "hidden", () => false);
}
