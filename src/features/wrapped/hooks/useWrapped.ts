"use client";

import { useCallback } from "react";
import useSWR from "swr";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { fetchJson } from "@/features/stats/hooks/useStatsData";
import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedPerson } from "@/lib/stats/wrapped-people";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import type { WrappedServerSummary } from "@/lib/stats/wrapped-server";
import { withBase } from "@/lib/base-path";

export type WrappedResponse = {
    wrapped: WrappedData;
    years: number[];
    /** Owners only: everyone with history in the selected year. */
    people: WrappedPerson[] | null;
    canPickUser: boolean;
    scope: WrappedScope;
    serverSummary: WrappedServerSummary | null;
    features: { tasteMatch: boolean; sharing: boolean };
};

export type WrappedSelection = { user?: string; year?: number; server?: string };

/**
 * Rewind selection lives in the URL (?user=&year=&server=) so the page is its own
 * share link and back/forward walks between recaps.
 */
export function useWrapped() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const user = searchParams.get("user");
    const year = searchParams.get("year");
    const server = searchParams.get("server");

    const params = new URLSearchParams();
    if (user) params.set("user", user);
    if (year) params.set("year", year);
    if (server) params.set("server", server);
    const query = params.toString();

    const { data, error, isLoading } = useSWR<WrappedResponse>(
        withBase(`/api/stats/wrapped${query ? `?${query}` : ""}`),
        fetchJson,
        { revalidateOnFocus: false, keepPreviousData: true },
    );

    const select = useCallback(
        (next: WrappedSelection) => {
            const updated = new URLSearchParams(searchParams.toString());
            if (next.user !== undefined) updated.set("user", next.user);
            if (next.year !== undefined) updated.set("year", String(next.year));
            if (next.server !== undefined) updated.set("server", next.server);
            router.replace(`${pathname}?${updated}`, { scroll: false });
        },
        [pathname, router, searchParams],
    );

    return { data, error: error as Error | undefined, isLoading, select, selectedUser: user };
}
