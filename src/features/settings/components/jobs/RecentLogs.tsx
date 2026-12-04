"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import clsx from "clsx";
import { Copy, ScrollText } from "lucide-react";
import { SkeletonRows } from "@/components/Skeleton";
import { useFeedback } from "@/components/ui/Feedback";
import { fetchJsonOrThrow } from "@/lib/swr-fetch";
import type { LogLevel, LogLine } from "@/lib/log-buffer";
import { withBase } from "@/lib/base-path";

const LOGS_POLL_MS = 10_000;
const LOG_LIMIT = 500;

const LEVEL_FILTERS: { value: LogLevel; label: string }[] = [
    { value: "debug", label: "All" },
    { value: "warn", label: "Warnings" },
    { value: "error", label: "Errors" },
];

const LEVEL_CLASS: Record<LogLevel, string> = {
    debug: "text-white/30",
    info: "text-white/50",
    warn: "text-amber-400",
    error: "text-rose-400",
};

const formatLine = (line: LogLine) => `${new Date(line.at).toISOString()} ${line.level.toUpperCase().padEnd(5)} ${line.text}`;

/** Owner-facing tail of the server log, redacted server-side, for issue reports. */
export function RecentLogs() {
    const { toast } = useFeedback();
    const [minLevel, setMinLevel] = useState<LogLevel>("debug");
    const [query, setQuery] = useState("");
    const { data, error, isLoading } = useSWR<{ lines: LogLine[] }>(
        withBase(`/api/settings/logs?level=${minLevel}&limit=${LOG_LIMIT}`),
        fetchJsonOrThrow,
        { refreshInterval: LOGS_POLL_MS, keepPreviousData: true },
    );

    const lines = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const all = data?.lines ?? [];
        return needle ? all.filter((l) => l.text.toLowerCase().includes(needle)) : all;
    }, [data, query]);

    const copyVisible = async () => {
        try {
            // Oldest first reads naturally in an issue report.
            await navigator.clipboard.writeText([...lines].reverse().map(formatLine).join("\n"));
            toast(`Copied ${lines.length} log lines`);
        } catch {
            toast("Could not copy to clipboard", "error");
        }
    };

    return (
        <div>
            <div className="flex flex-wrap items-center gap-3 mb-6">
                <div className="p-2 bg-white/5 rounded-lg">
                    <ScrollText className="w-5 h-5 text-white/70" />
                </div>
                <h3 className="text-lg font-bold text-white mr-auto">Recent logs</h3>

                <div role="radiogroup" aria-label="Filter by level" className="flex items-center gap-1 rounded-full border border-white/5 bg-white/5 p-1">
                    {LEVEL_FILTERS.map((f) => (
                        <button
                            key={f.value}
                            type="button"
                            role="radio"
                            aria-checked={minLevel === f.value}
                            onClick={() => setMinLevel(f.value)}
                            className={clsx(
                                "rounded-full px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap",
                                minLevel === f.value ? "bg-amber-500 text-black" : "text-white/60 hover:text-white"
                            )}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>

                <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter…"
                    aria-label="Filter log lines"
                    className="w-full sm:w-40 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/80 placeholder:text-white/30 focus:outline-none focus:border-amber-500/50"
                />

                <button
                    type="button"
                    onClick={copyVisible}
                    disabled={lines.length === 0}
                    className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                </button>
            </div>

            <p className="text-xs text-white/40 mb-3">
                The last {LOG_LIMIT} lines since the server started, newest first. Tokens and webhook secrets are masked, but
                usernames and IPs are not — review before posting publicly.
            </p>

            <div className="bg-black/30 rounded-2xl border border-white/5 overflow-hidden">
                {isLoading && !data ? (
                    <div className="p-4">
                        <SkeletonRows count={4} />
                    </div>
                ) : error ? (
                    <p className="p-6 text-sm text-rose-400">Failed to load logs.</p>
                ) : lines.length === 0 ? (
                    <p className="p-6 text-sm text-white/40">No log lines match.</p>
                ) : (
                    <ol className="max-h-[28rem] overflow-y-auto custom-scrollbar p-3 font-mono text-[11px] leading-relaxed">
                        {lines.map((line) => (
                            <li key={line.seq} className="flex gap-3 py-0.5 hover:bg-white/[0.03]">
                                <time className="shrink-0 text-white/30 tabular-nums" dateTime={new Date(line.at).toISOString()}>
                                    {new Date(line.at).toLocaleTimeString("en-GB")}
                                </time>
                                <span className={clsx("shrink-0 w-10 uppercase font-bold", LEVEL_CLASS[line.level])}>{line.level}</span>
                                <span className="min-w-0 whitespace-pre-wrap break-words text-white/75">{line.text}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
        </div>
    );
}
