"use client";

import useSWR from "swr";
import { fetchJsonOrThrow } from "@/lib/swr-fetch";
import { withBase } from "@/lib/base-path";
import { formatDate } from "@/lib/format";
import type { RewatchSummary } from "@/lib/history/rewatch";
import { DetailBadge } from "./HistoryHelpers";

/**
 * "Watched 3× · since 2 Mar 2025" for this user and this item, across servers.
 * Lives in the history detail (opened from History and from a user's Recently
 * Played), not on the live dashboard. Counted like the statistics pages:
 * qualified plays, once per day.
 */
export function RewatchRow({ userId, mediaId, user }: { userId: string; mediaId: number; user: string }) {
    const { data } = useSWR<RewatchSummary>(
        withBase(`/api/history/rewatch?userId=${encodeURIComponent(userId)}&mediaId=${mediaId}`),
        fetchJsonOrThrow,
        { revalidateOnFocus: false },
    );
    if (!data) return null;

    const label = data.plays === 0 ? "No full plays yet" : data.plays === 1 ? "Once" : `${data.plays}× since ${formatDate(data.firstAt ?? 0)}`;
    const title = data.plays > 0 && data.firstAt && data.lastAt
        ? `${user}: first ${formatDate(data.firstAt)}, last ${formatDate(data.lastAt)} (plays of at least 20%, once per day)`
        : `${user} hasn't watched at least 20% of this yet`;

    return (
        <div className="flex justify-between items-center gap-4">
            <span className="text-xs text-white/30 font-bold uppercase tracking-wider shrink-0 w-16 sm:w-auto truncate">Watched</span>
            <div className="h-px flex-1 bg-white/5 mx-2"></div>
            <span title={title} className="max-w-[60%]">
                <DetailBadge>
                    <span className="truncate">{label}</span>
                </DetailBadge>
            </span>
        </div>
    );
}
