"use client";

import { useState } from "react";
import { Check, Download, Globe, Link2, Share2 } from "lucide-react";
import type { WrappedData } from "@/lib/stats/wrapped";
import { BASE_PATH } from "@/lib/base-path";
import { buildShareUrl } from "../../lib/wrapped-format";
import { summaryFromWrapped } from "../../lib/summary-model";
import { useCopyText } from "../../hooks/useCopyText";
import { useShareImage } from "../../hooks/useShareImage";
import { SummaryView } from "../summary/SummaryView";
import { ShareLinksSheet } from "../share/ShareLinksSheet";
import { StoryCard } from "./StoryCard";

const PRIMARY = "flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-amber-300 disabled:opacity-50";
const SECONDARY = "flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/10";

function ImageActions({ data }: { data: WrappedData }) {
    const { busy, error, save, share } = useShareImage(summaryFromWrapped(data));
    return (
        <>
            <div className="flex gap-2">
                <button type="button" onClick={save} disabled={busy} className={PRIMARY}>
                    <Download className="h-4 w-4" aria-hidden />
                    Save image
                </button>
                <button type="button" onClick={share} disabled={busy} className={PRIMARY}>
                    <Share2 className="h-4 w-4" aria-hidden />
                    Share
                </button>
            </div>
            {error && <p role="alert" className="mt-1 text-center text-[11px] text-rose-300">{error}</p>}
        </>
    );
}

/** The story's last card: the year at a glance, a share image, and the links to pass it on. */
export function SummaryCard({
    data,
    sharing = false,
    serverId = null,
}: {
    data: WrappedData;
    /** Public share links are on for this server and this is the caller's own Rewind. */
    sharing?: boolean;
    serverId?: string | null;
}) {
    const { state: copied, copy } = useCopyText();
    const [linksOpen, setLinksOpen] = useState(false);
    const empty = data.totals.seconds <= 0;

    return (
        <StoryCard eyebrow={`That was ${data.year}`} tone="amber">
            {empty ? (
                <>
                    <p className="text-3xl font-bold leading-tight text-white">Your {data.year} story is still unwritten.</p>
                    <p className="mt-3 text-sm text-white/65">Press play on something good and come back. Your Rewind fills in as you watch.</p>
                </>
            ) : (
                <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none]">
                    <p className="mb-3 text-xl font-bold leading-tight text-white">Thanks for watching, {data.userName}.</p>
                    <SummaryView model={summaryFromWrapped(data)} compact />
                </div>
            )}
            <div className="mt-auto space-y-2 pt-3">
                {!empty && <ImageActions data={data} />}
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => copy(buildShareUrl(window.location.origin + BASE_PATH, data.userId, data.year))}
                        className={SECONDARY}
                    >
                        {copied === "ok" ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Link2 className="h-3.5 w-3.5" aria-hidden />}
                        {copied === "ok" ? "Link copied" : copied === "failed" ? "Copy failed — use the address bar" : "Copy link"}
                    </button>
                    {sharing && !empty && (
                        <button type="button" onClick={() => setLinksOpen(true)} aria-haspopup="dialog" className={SECONDARY}>
                            <Globe className="h-3.5 w-3.5" aria-hidden />
                            Public links
                        </button>
                    )}
                </div>
                <p className="text-center text-[11px] text-white/40">
                    &ldquo;Copy link&rdquo; opens only for you and the Plexmo owner once signed in.
                </p>
            </div>
            {linksOpen && <ShareLinksSheet isOpen onClose={() => setLinksOpen(false)} year={data.year} serverId={serverId} />}
        </StoryCard>
    );
}
