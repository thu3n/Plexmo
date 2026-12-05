"use client";

import { useEffect, useState } from "react";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import { useTasteMatch } from "../../hooks/useTasteMatch";
import { consentAudience, shouldHideTasteCard, tasteUnavailableCopy } from "../../lib/taste-api";
import { TasteConsentDialog } from "../consent/TasteConsentDialog";
import { StoryCard } from "./StoryCard";
import { TasteMatchView } from "./TasteMatchView";

/**
 * "Your taste twin". Fetches only once the card comes near (`near`), drops
 * out of the story (`onHiddenChange`) for excluded viewers or a disabled
 * feature, and back in when they rejoin from the privacy control. Name
 * consent is asked inline; matches work without it, under a nickname.
 */
export function TasteMatchCard({
    year,
    scope,
    near,
    onHiddenChange,
}: {
    year: number;
    scope: WrappedScope | null | undefined;
    near: boolean;
    onHiddenChange?: (hidden: boolean) => void;
}) {
    const { data, error, setConsent } = useTasteMatch(year, scope?.serverId, near);
    const [dialogOpen, setDialogOpen] = useState(false);
    const hidden = !!data && shouldHideTasteCard(data);

    useEffect(() => {
        if (data) onHiddenChange?.(hidden);
    }, [data, hidden, onHiddenChange]);

    if (hidden) return null;
    const match = data?.available ? data.matches[0] : undefined;

    return (
        <StoryCard eyebrow="Taste match" tone="emerald">
            {error ? (
                <p className="m-auto text-center text-sm text-white/60">{error.message}</p>
            ) : !data ? (
                <div className="m-auto flex flex-col items-center gap-3" aria-busy="true">
                    <div className="h-16 w-16 animate-pulse rounded-full bg-white/10 motion-reduce:animate-none" />
                    <p className="text-sm text-white/50">Finding your taste twin…</p>
                </div>
            ) : match ? (
                <TasteMatchView match={match} consent={data.consent} onOpenConsent={() => setDialogOpen(true)} />
            ) : (
                <p className="m-auto max-w-[16rem] text-center text-base text-white/70">{tasteUnavailableCopy(data)}</p>
            )}
            <TasteConsentDialog
                isOpen={dialogOpen}
                audience={consentAudience(scope)}
                onClose={() => setDialogOpen(false)}
                onChoose={setConsent}
            />
        </StoryCard>
    );
}
