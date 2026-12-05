"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useShareLinks } from "../../hooks/useShareLinks";
import { DEFAULT_EXPIRY, EXPIRY_CHOICES, fullShareUrl, type ShareExpiryDays } from "../../lib/share-links";
import { ShareLinkRow } from "./ShareLinkRow";

/**
 * Public share links for the caller's own Rewind: create one with an expiry,
 * copy it, revoke it. Anyone holding a link sees the frozen summary without
 * signing in, so the copy says exactly what is (and isn't) in it.
 */
export function ShareLinksSheet({
    isOpen,
    onClose,
    year,
    serverId,
}: {
    isOpen: boolean;
    onClose: () => void;
    year: number;
    serverId: string | null | undefined;
}) {
    const { links, error, create, revoke } = useShareLinks(year, serverId);
    const [expiry, setExpiry] = useState<ShareExpiryDays>(DEFAULT_EXPIRY);
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);
    // Raw tokens come back only from create; remember this session's so they stay copyable.
    const [urls, setUrls] = useState<Record<string, string>>({});
    const [now] = useState(() => Date.now());

    const onCreate = async () => {
        setCreating(true);
        setCreateError(null);
        try {
            const created = await create(expiry);
            setUrls((prev) => ({ ...prev, [created.id]: fullShareUrl(created.path, window.location.origin) }));
        } catch (err) {
            setCreateError(err instanceof Error ? err.message : "Could not create the link");
        } finally {
            setCreating(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Public links"
            size="md"
            className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        >
            <p className="text-sm leading-relaxed text-white/60">
                Anyone with a link can see your {year} summary without signing in: your name, watch time, top titles and
                genre. Other people, servers and devices are never included. The summary is frozen when you create the link.
            </p>

            <div className="mt-5 flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1">
                    <label htmlFor="share-expiry" className="text-xs text-white/50">Expires after</label>
                    <select
                        id="share-expiry"
                        value={expiry}
                        onChange={(e) => setExpiry(Number(e.target.value) as ShareExpiryDays)}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50 [&>option]:bg-slate-900"
                    >
                        {EXPIRY_CHOICES.map((days) => (
                            <option key={days} value={days}>{days} days</option>
                        ))}
                    </select>
                </div>
                <button
                    type="button"
                    onClick={onCreate}
                    disabled={creating}
                    className="rounded-full bg-amber-400 px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-amber-300 disabled:opacity-50"
                >
                    {creating ? "Creating…" : "Create link"}
                </button>
            </div>
            {createError && (
                <p role="alert" className="mt-3 text-sm text-rose-300">
                    {createError}
                </p>
            )}

            <div className="mt-6">
                {error ? (
                    <p role="alert" className="text-sm text-rose-300">{error.message}</p>
                ) : !links ? (
                    <div className="h-16 animate-pulse rounded-2xl bg-white/5 motion-reduce:animate-none" aria-busy="true" />
                ) : links.length === 0 ? (
                    <p className="text-sm text-white/45">No links yet.</p>
                ) : (
                    <ul className="space-y-2" aria-label="Your share links">
                        {links.map((item) => (
                            <ShareLinkRow key={item.id} item={item} url={urls[item.id] ?? null} now={now} onRevoke={revoke} />
                        ))}
                    </ul>
                )}
                {links && links.some((l) => l.status === "active" && !urls[l.id]) && (
                    <p className="mt-3 text-[11px] text-white/40">
                        A link can only be copied right after it is created. Lost one? Revoke it and create a new one.
                    </p>
                )}
            </div>
        </Modal>
    );
}
