"use client";

import { useCallback, useState } from "react";
import useSWR from "swr";
import { fetchJsonOrThrow } from "@/lib/swr-fetch";
import { putConsent, tasteKey, type TasteResponse, type TasteVisibility } from "../lib/taste-api";

/**
 * The caller's taste matches for one year/server, fetched only once `active`
 * has been true (the card came near, or the privacy control opened). The
 * card and the privacy control share the key, so a consent change made in
 * either refreshes both. Never cached server-side: consent applies at once.
 */
export function useTasteMatch(year: number, serverId: string | null | undefined, active: boolean) {
    const [activated, setActivated] = useState(active);
    if (active && !activated) setActivated(true);

    const key = tasteKey(year, serverId);
    const { data, error, mutate } = useSWR<TasteResponse>(activated ? key : null, fetchJsonOrThrow, {
        revalidateOnFocus: false,
    });
    const [saving, setSaving] = useState(false);

    const setConsent = useCallback(
        async (visibility: TasteVisibility) => {
            setSaving(true);
            try {
                await putConsent(visibility);
                await mutate();
            } finally {
                setSaving(false);
            }
        },
        [mutate],
    );

    return { data, error: error as Error | undefined, saving, setConsent };
}
