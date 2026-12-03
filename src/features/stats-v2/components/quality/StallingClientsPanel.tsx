"use client";

import { useMemo, useState } from "react";
import { DEFAULT_LIST_LIMIT, EXPANDED_LIMIT, ExpandToggle, Panel } from "../Panel";
import { InitialBadge, RankedList, type RankedRow } from "../RankedList";
import { formatCount, formatWatchTime } from "../../lib/overview-math";
import { useStallingClients } from "../../hooks/quality";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** Stalls are minutes, not days: "12 min" below an hour, watch-time scale above. */
const formatStallTime = (seconds: number): string => {
    const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
    return minutes < MINUTES_PER_HOUR ? `${Math.max(1, minutes)} min` : formatWatchTime(seconds);
};

/** Platform + player combinations ranked by time lost to buffering. */
export function StallingClientsPanel({ days, serverId }: { days: number; serverId: string | null }) {
    const [expanded, setExpanded] = useState(false);
    const data = useStallingClients(days, serverId, expanded ? EXPANDED_LIMIT : DEFAULT_LIST_LIMIT);

    const rows = useMemo<RankedRow[] | undefined>(
        () =>
            data?.items.map((client) => ({
                key: `${client.platform}|${client.player}`,
                label: client.player === client.platform ? client.player : `${client.player} · ${client.platform}`,
                sub: `${formatCount(client.stalledPlays)} of ${formatCount(client.plays)} plays stalled`,
                icon: <InitialBadge label={client.platform} />,
                values: [formatStallTime(client.stallSeconds), `${client.share}%`],
                magnitude: client.stallSeconds,
            })),
        [data],
    );

    return (
        <Panel
            id="quality-stalls"
            title="Clients that stall"
            action={data && data.items.length >= DEFAULT_LIST_LIMIT && (
                <ExpandToggle expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
            )}
        >
            <RankedList
                rows={rows}
                columns={["Stalled", "Share"]}
                skeletonRows={6}
                emptyText="No buffering recorded in this period"
            />
        </Panel>
    );
}
