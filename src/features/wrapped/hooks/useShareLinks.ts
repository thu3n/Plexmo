"use client";

import { useCallback } from "react";
import useSWR from "swr";
import { SHARES_URL, shareItemUrl, shareRequest, type ShareExpiryDays, type ShareListItem } from "../lib/share-links";

type CreatedShare = { id: string; path: string; expiresAt: number };

/**
 * The caller's public share links. The raw token exists only in the create
 * response (the server stores a hash), so the new link's path is returned to
 * the caller to show/copy right away — the list can never show it again.
 */
export function useShareLinks(year: number, serverId: string | null | undefined) {
    const { data, error, mutate } = useSWR<ShareListItem[]>(SHARES_URL, (url: string) => shareRequest<ShareListItem[]>(url), {
        revalidateOnFocus: false,
    });

    const create = useCallback(
        async (expiresInDays: ShareExpiryDays): Promise<CreatedShare> => {
            const created = await shareRequest<CreatedShare>(SHARES_URL, {
                method: "POST",
                body: { year, ...(serverId ? { server: serverId } : {}), expiresInDays },
            });
            await mutate();
            return created;
        },
        [mutate, serverId, year],
    );

    const revoke = useCallback(
        async (id: string) => {
            await shareRequest<null>(shareItemUrl(id), { method: "DELETE" });
            await mutate();
        },
        [mutate],
    );

    return { links: data, error: error as Error | undefined, create, revoke };
}
