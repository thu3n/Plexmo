"use client";

import { useCallback } from "react";
import useSWR from "swr";
import { fetchJsonOrThrow, requestJson } from "@/lib/swr-fetch";
import { withBase } from "@/lib/base-path";
import type { WrappedSettings } from "@/lib/stats/wrapped-settings";
import type { PublicServer } from "@/lib/servers";
import { SERVERS_KEY, isManagedServer } from "@/features/server/hooks/useServers";

export const REWIND_SETTINGS_URL = withBase("/api/settings/wrapped");
export const REWIND_CONSENT_RESET_URL = withBase("/api/settings/wrapped/consent");

/**
 * Owner-only Rewind settings (GET/PUT /api/settings/wrapped) plus the number
 * of configured servers, which decides whether the scope choice is shown.
 * PUT answers with the full stored settings, so the cache takes that verbatim.
 */
export function useRewindSettings() {
    const { data, error, isLoading, mutate } = useSWR<WrappedSettings>(REWIND_SETTINGS_URL, fetchJsonOrThrow);
    const servers = useSWR<{ servers: PublicServer[] }>(SERVERS_KEY, fetchJsonOrThrow).data;
    const serverCount = servers ? servers.servers.filter(isManagedServer).length : null;

    const update = useCallback(
        async (patch: Partial<WrappedSettings>) => {
            const saved = await requestJson<WrappedSettings>(REWIND_SETTINGS_URL, { method: "PUT", body: patch });
            await mutate(saved, { revalidate: false });
        },
        [mutate],
    );

    /** Every user's taste consent back to unset; resolves to how many choices were cleared. */
    const resetConsents = useCallback(async (): Promise<number> => {
        const { reset } = await requestJson<{ reset: number }>(REWIND_CONSENT_RESET_URL, { method: "DELETE" });
        return reset;
    }, []);

    return { settings: data, error: error as Error | undefined, isLoading, serverCount, update, resetConsents };
}
