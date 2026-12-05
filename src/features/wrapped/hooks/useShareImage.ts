"use client";

import { useState } from "react";
import { layoutShareImage } from "../lib/share-image-layout";
import { renderShareImage } from "../lib/share-image-render";
import type { SummaryModel } from "../lib/summary-model";

export const shareImageFileName = (year: number): string => `plexmo-rewind-${year}.png`;

const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoke on the next tick: some browsers start the download asynchronously.
    setTimeout(() => URL.revokeObjectURL(url));
};

const isDomError = (err: unknown, name: string) => err instanceof DOMException && err.name === name;

/** Share sheet when it takes files; a lost user activation (slow render, Safari) falls back to a download. */
const shareOrDownload = async (blob: Blob, file: File, title: string) => {
    if (typeof navigator.canShare !== "function" || !navigator.canShare({ files: [file] })) return download(blob, file.name);
    try {
        await navigator.share({ files: [file], title });
    } catch (err) {
        if (!isDomError(err, "NotAllowedError")) throw err;
        download(blob, file.name);
    }
};

/**
 * "Save image" / "Share" for the summary: renders the 1080×1920 PNG in the
 * browser, then hands it to the native share sheet when it accepts files,
 * otherwise downloads it.
 */
export function useShareImage(model: SummaryModel) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const run = async (mode: "save" | "share") => {
        setBusy(true);
        setError(null);
        try {
            const blob = await renderShareImage(layoutShareImage(model));
            const name = shareImageFileName(model.year);
            const file = new File([blob], name, { type: "image/png" });
            if (mode === "share") await shareOrDownload(blob, file, `Plexmo Rewind ${model.year}`);
            else download(blob, name);
        } catch (err) {
            // Closing the share sheet is not an error.
            if (!isDomError(err, "AbortError")) setError(err instanceof Error ? err.message : "Could not create the image");
        } finally {
            setBusy(false);
        }
    };

    return { busy, error, save: () => run("save"), share: () => run("share") };
}
