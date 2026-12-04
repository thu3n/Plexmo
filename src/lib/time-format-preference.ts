"use client";

import { useSyncExternalStore } from "react";
import type { TimeFormat } from "@/features/dashboard/utils/sessionFacts";

/**
 * How Now Playing cards show playback time: "minutes" (130:05, the default)
 * or "hours" (2:10:05). A personal display preference, so it lives in
 * localStorage like the desktop navigation mode. The custom event keeps the
 * open dashboard in sync within the same tab.
 */
const TIME_FORMAT_KEY = "plexmo.timeFormat";
const CHANGE_EVENT = "plexmo:time-format-pref";
const DEFAULT_FORMAT: TimeFormat = "minutes";

const subscribe = (callback: () => void) => {
    window.addEventListener("storage", callback);
    window.addEventListener(CHANGE_EVENT, callback);
    return () => {
        window.removeEventListener("storage", callback);
        window.removeEventListener(CHANGE_EVENT, callback);
    };
};

const getSnapshot = (): TimeFormat => {
    try {
        return localStorage.getItem(TIME_FORMAT_KEY) === "hours" ? "hours" : DEFAULT_FORMAT;
    } catch {
        return DEFAULT_FORMAT;
    }
};

const getServerSnapshot = (): TimeFormat => DEFAULT_FORMAT;

export function useTimeFormat(): [TimeFormat, (format: TimeFormat) => void] {
    const format = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    const setFormat = (value: TimeFormat) => {
        try {
            localStorage.setItem(TIME_FORMAT_KEY, value);
        } catch {
            // Storage blocked (private mode): the choice just won't persist.
        }
        window.dispatchEvent(new Event(CHANGE_EVENT));
    };
    return [format, setFormat];
}
