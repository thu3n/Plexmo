"use client";

import useSWR from "swr";
import { Copy, Server } from "lucide-react";
import { SettingsCard } from "@/features/settings/components/ui/SettingsShell";
import { Skeleton } from "@/components/Skeleton";
import { useFeedback } from "@/components/ui/Feedback";
import { fetchJsonOrThrow } from "@/lib/swr-fetch";
import type { SystemInfo } from "@/lib/system-info";
import { withBase } from "@/lib/base-path";

const BYTES_PER_MB = 1024 * 1024;
const SECONDS_PER_HOUR = 3600;
const HOURS_PER_DAY = 24;

const formatMb = (bytes: number | null) => (bytes === null ? "Unknown" : `${(bytes / BYTES_PER_MB).toFixed(1)} MB`);

const formatUptime = (seconds: number) => {
    const hours = Math.floor(seconds / SECONDS_PER_HOUR);
    return hours >= HOURS_PER_DAY ? `${Math.floor(hours / HOURS_PER_DAY)}d ${hours % HOURS_PER_DAY}h` : `${hours}h ${Math.floor((seconds % SECONDS_PER_HOUR) / 60)}m`;
};

const schemaLabel = (info: SystemInfo) =>
    info.schemaVersion === info.latestSchemaVersion
        ? `v${info.schemaVersion} (current)`
        : `v${info.schemaVersion ?? "?"} of v${info.latestSchemaVersion}`;

/** Plain-text block for GitHub issues — no secrets, no usernames. */
export const buildDiagnostics = (info: SystemInfo, version: string | undefined) =>
    [
        `Plexmo: v${version ?? "unknown"}`,
        `Schema: ${schemaLabel(info)}`,
        `Node: ${info.nodeVersion} (${info.platform})`,
        `Time zone: ${info.timeZone}`,
        `Database: ${formatMb(info.databaseBytes)}, ${info.historyRows.toLocaleString("en-US")} history rows`,
        `Servers monitored: ${info.monitoredServers}, active sessions: ${info.activeSessions}`,
        `Uptime: ${formatUptime(info.uptimeSeconds)}, memory: ${formatMb(info.memoryRssBytes)}`,
    ].join("\n");

function Fact({ label, value }: { label: string; value: string }) {
    return (
        <div className="space-y-1 min-w-0">
            <dt className="text-xs text-white/40">{label}</dt>
            <dd className="text-sm font-medium text-white/80 break-words">{value}</dd>
        </div>
    );
}

/** Owner-only runtime facts; renders nothing for other roles (the route returns 403). */
export function SystemCard({ version }: { version: string | undefined }) {
    const { toast } = useFeedback();
    const { data, error, isLoading } = useSWR<SystemInfo>(withBase("/api/settings/system"), fetchJsonOrThrow, {
        revalidateOnFocus: false,
        shouldRetryOnError: false,
    });
    if (error) return null;

    const copy = async () => {
        if (!data) return;
        try {
            await navigator.clipboard.writeText(buildDiagnostics(data, version));
            toast("Diagnostics copied");
        } catch {
            toast("Could not copy to clipboard", "error");
        }
    };

    return (
        <SettingsCard>
            <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2">
                        <h3 className="text-xl font-bold text-white">System</h3>
                        <p className="text-sm text-white/50 max-w-xl leading-relaxed">
                            Runtime and database details. Copy them into a GitHub issue together with the logs from Settings → Jobs.
                        </p>
                    </div>
                    <Server className="w-8 h-8 text-amber-500/50 shrink-0" />
                </div>

                {isLoading || !data ? (
                    <Skeleton className="h-32" />
                ) : (
                    <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-4">
                        <Fact label="Database schema" value={schemaLabel(data)} />
                        <Fact label="Database size" value={formatMb(data.databaseBytes)} />
                        <Fact label="History rows" value={data.historyRows.toLocaleString("en-US")} />
                        <Fact label="Monitored servers" value={String(data.monitoredServers)} />
                        <Fact label="Active sessions" value={String(data.activeSessions)} />
                        <Fact label="Time zone" value={data.timeZone} />
                        <Fact label="Node.js" value={`${data.nodeVersion} · ${data.platform}`} />
                        <Fact label="Uptime" value={formatUptime(data.uptimeSeconds)} />
                        <Fact label="Memory (RSS)" value={formatMb(data.memoryRssBytes)} />
                        <div className="col-span-2 md:col-span-3">
                            <Fact label="Database file" value={data.databasePath} />
                        </div>
                    </dl>
                )}

                <div className="pt-4 border-t border-white/5">
                    <button
                        type="button"
                        onClick={copy}
                        disabled={!data}
                        className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-amber-500/30 text-white/80 hover:text-white text-sm font-medium transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                        <Copy className="w-4 h-4" />
                        Copy diagnostics
                    </button>
                </div>
            </div>
        </SettingsCard>
    );
}
