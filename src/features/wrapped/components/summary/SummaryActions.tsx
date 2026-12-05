"use client";

import { useState } from "react";
import { Check, Download, Globe, Link2, Share2 } from "lucide-react";
import type { WrappedData } from "@/lib/stats/wrapped";
import { BASE_PATH } from "@/lib/base-path";
import { buildShareUrl } from "../../lib/wrapped-format";
import { summaryFromWrapped } from "../../lib/summary-model";
import { useCopyText } from "../../hooks/useCopyText";
import { useShareImage } from "../../hooks/useShareImage";
import { useStoryHold } from "../story/story-context";
import { ShareLinksSheet } from "../share/ShareLinksSheet";

const PRIMARY =
    "flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-amber-300 disabled:opacity-50";
export const SECONDARY_ACTION =
    "flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/15";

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
            {error && <p role="alert" className="mt-1 text-center text-[11px] text-rose-200">{error}</p>}
        </>
    );
}

/**
 * Share actions for a Rewind: the share image, the private link, and public
 * links when enabled. Shared by the landing summary and the story's last
 * slide; the public-links sheet pauses the story while open.
 */
export function SummaryActions({
    data,
    sharing,
    serverId,
}: {
    data: WrappedData;
    sharing: boolean;
    serverId: string | null;
}) {
    const { state: copied, copy } = useCopyText();
    const [linksOpen, setLinksOpen] = useState(false);
    const empty = data.totals.seconds <= 0;
    useStoryHold(linksOpen);

    return (
        <div className="space-y-2">
            {!empty && <ImageActions data={data} />}
            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={() => copy(buildShareUrl(window.location.origin + BASE_PATH, data.userId, data.year))}
                    className={SECONDARY_ACTION}
                >
                    {copied === "ok" ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Link2 className="h-3.5 w-3.5" aria-hidden />}
                    {copied === "ok" ? "Link copied" : copied === "failed" ? "Copy failed. Use the address bar." : "Copy link"}
                </button>
                {sharing && !empty && (
                    <button type="button" onClick={() => setLinksOpen(true)} aria-haspopup="dialog" className={SECONDARY_ACTION}>
                        <Globe className="h-3.5 w-3.5" aria-hidden />
                        Public links
                    </button>
                )}
            </div>
            <p className="text-center text-[11px] text-white/65">
                &ldquo;Copy link&rdquo; opens only for you and the Plexmo owner once signed in.
            </p>
            {linksOpen && <ShareLinksSheet isOpen onClose={() => setLinksOpen(false)} year={data.year} serverId={serverId} />}
        </div>
    );
}
