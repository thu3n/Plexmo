"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_TERMINATE_REASON, TERMINATE_REASON_MAX_LENGTH } from "@/lib/terminate-reason";

const PRESET_MESSAGES = ["Server maintenance", "Too many streams", "Please contact me"];

/**
 * In-card confirmation for stopping a stream, with an optional message Plex
 * shows the viewer. Sized to fit the 252px card: no hero icon, one input,
 * preset chips that wrap.
 */
export function StopStreamDialog({
    user,
    isTerminating,
    error,
    onCancel,
    onConfirm,
}: {
    user: string;
    isTerminating: boolean;
    error: string | null;
    onCancel: () => void;
    onConfirm: (reason: string) => void;
}) {
    const [message, setMessage] = useState("");
    const cancelRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        cancelRef.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onCancel();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onCancel]);

    return (
        <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="stop-stream-title"
            onClick={(event) => event.stopPropagation()}
            className="absolute inset-0 z-50 flex flex-col justify-center gap-2 overflow-y-auto bg-[#05070f]/[0.97] p-4"
        >
            <div>
                <h3 id="stop-stream-title" className="text-sm font-bold text-white">Stop stream?</h3>
                <p className="mt-0.5 truncate text-xs text-white/50">
                    Stops <strong className="text-white/80">{user}</strong>&apos;s playback.
                </p>
            </div>

            <input
                type="text"
                value={message}
                maxLength={TERMINATE_REASON_MAX_LENGTH}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === "Enter" && !isTerminating) onConfirm(message);
                }}
                placeholder="Message to viewer (optional)"
                title={`Leave empty to send: “${DEFAULT_TERMINATE_REASON}”`}
                aria-label="Message shown to the viewer"
                className="min-h-9 w-full shrink-0 rounded-lg border border-white/10 bg-slate-900 px-2.5 text-xs text-white placeholder:text-white/30 focus:border-amber-400/60 focus:outline-none"
            />

            <div className="flex flex-wrap gap-1.5">
                {PRESET_MESSAGES.map((preset) => (
                    <button
                        key={preset}
                        type="button"
                        onClick={() => setMessage(preset)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                            message === preset
                                ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                                : "border-white/10 bg-white/5 text-white/60 hover:text-white"
                        }`}
                    >
                        {preset}
                    </button>
                ))}
            </div>

            {error && (
                <p role="alert" className="truncate text-xs text-rose-300" title={error}>
                    {error}
                </p>
            )}

            <div className="flex gap-2">
                <button
                    ref={cancelRef}
                    type="button"
                    onClick={onCancel}
                    className="min-h-10 flex-1 rounded-lg bg-white/10 text-sm font-medium text-white transition-colors hover:bg-white/20"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={() => onConfirm(message)}
                    disabled={isTerminating}
                    className="min-h-10 flex-1 rounded-lg bg-rose-500 text-sm font-bold text-white transition-colors hover:bg-rose-600 disabled:opacity-50"
                >
                    {isTerminating ? "Stopping…" : "Stop stream"}
                </button>
            </div>
        </div>
    );
}
