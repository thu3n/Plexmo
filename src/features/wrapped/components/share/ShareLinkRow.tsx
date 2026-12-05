"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useCopyText } from "../../hooks/useCopyText";
import { expiryLabel, viewsLabel, type ShareListItem } from "../../lib/share-links";

const SMALL_BUTTON = "rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50";

/** One share link: status, expiry, views; Copy when this session still knows its URL; Revoke after a confirm step. */
export function ShareLinkRow({
    item,
    url,
    now,
    onRevoke,
}: {
    item: ShareListItem;
    /** Known only for links created in this session — the server keeps just a hash of the token. */
    url: string | null;
    now: number;
    onRevoke: (id: string) => Promise<void>;
}) {
    const { state, copy } = useCopyText();
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const active = item.status === "active";

    const revoke = async () => {
        setBusy(true);
        setError(null);
        try {
            await onRevoke(item.id);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not revoke the link");
            setBusy(false);
            setConfirming(false);
        }
    };

    return (
        <li className="rounded-2xl border border-white/5 bg-white/[0.03] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-sm">
                    <p className="font-semibold text-white">Rewind {item.year}</p>
                    <p className="text-xs text-white/50">
                        {expiryLabel(item, now)} · {viewsLabel(item.viewCount)}
                    </p>
                </div>
                {active && !confirming && (
                    <div className="flex gap-2">
                        {url && (
                            <button
                                type="button"
                                onClick={() => copy(url)}
                                aria-label={`Copy link for Rewind ${item.year}`}
                                className={`${SMALL_BUTTON} flex items-center gap-1 text-white/85 hover:bg-white/10`}
                            >
                                {state === "ok" ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                                {state === "ok" ? "Copied" : "Copy"}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setConfirming(true)}
                            className={`${SMALL_BUTTON} text-rose-300 hover:bg-rose-500/10`}
                        >
                            Revoke
                        </button>
                    </div>
                )}
            </div>
            {state === "failed" && url && (
                <p className="mt-2 break-all text-xs text-white/60">Copy failed. Select and copy the link: {url}</p>
            )}
            {confirming && (
                <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Confirm revoke">
                    <p className="mr-auto text-xs text-white/70">Revoke this link? It stops working for everyone at once.</p>
                    <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={`${SMALL_BUTTON} text-white/80 hover:bg-white/10`}>
                        Cancel
                    </button>
                    <button type="button" disabled={busy} onClick={revoke} className={`${SMALL_BUTTON} border-rose-500/40 bg-rose-500/80 text-white hover:bg-rose-500`}>
                        Yes, revoke
                    </button>
                </div>
            )}
            {error && (
                <p role="alert" className="mt-2 text-xs text-rose-300">
                    {error}
                </p>
            )}
        </li>
    );
}
