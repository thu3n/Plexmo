"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import { useTasteMatch } from "../../hooks/useTasteMatch";
import { consentAudience, shouldHideTasteCard, tasteUnavailableCopy } from "../../lib/taste-api";
import { TasteConsentDialog } from "../consent/TasteConsentDialog";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { useStoryHold } from "../story/story-context";
import { BODY, MUTED } from "../story/type";
import { TasteMatchView } from "./TasteMatchView";

/**
 * "Your taste twin". Fetches only once the card comes near (`near`), drops
 * out of the story (`onHiddenChange`) for excluded viewers or a disabled
 * feature, and back in when they rejoin from the privacy control. Name
 * consent is asked inline; matches work without it, under a nickname. The
 * story pauses while the consent dialog is open.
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
    useStoryHold(dialogOpen);

    useEffect(() => {
        if (data) onHiddenChange?.(hidden);
    }, [data, hidden, onHiddenChange]);

    if (hidden) return null;
    const match = data?.available ? data.matches[0] : undefined;

    return (
        <Slide>
            <Teaser>Someone here watches like you.</Teaser>
            <Payoff className="mt-auto flex min-h-0 flex-col">
                {error ? (
                    <p className={clsx(BODY, MUTED)}>{error.message}</p>
                ) : !data ? (
                    <div className="flex flex-col gap-3" aria-busy="true">
                        <div className="h-16 w-16 animate-pulse rounded-full bg-[color-mix(in_srgb,var(--story-fg)_20%,transparent)] motion-reduce:animate-none" />
                        <p className={clsx(BODY, MUTED)}>Finding your taste twin…</p>
                    </div>
                ) : match ? (
                    <TasteMatchView match={match} consent={data.consent} onOpenConsent={() => setDialogOpen(true)} />
                ) : (
                    <p className={BODY}>{tasteUnavailableCopy(data)}</p>
                )}
            </Payoff>
            <TasteConsentDialog
                isOpen={dialogOpen}
                audience={consentAudience(scope)}
                onClose={() => setDialogOpen(false)}
                onChoose={setConsent}
            />
        </Slide>
    );
}
