"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Switch } from "@/features/notifications/components/Switch";
import type { WrappedScope } from "@/lib/stats/wrapped-scope";
import { useTasteMatch } from "../../hooks/useTasteMatch";
import { consentAudience, type TasteVisibility } from "../../lib/taste-api";

const PILL_CLASS =
    "flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/10";

/**
 * Change or withdraw taste-match consent at any time, from the Rewind header.
 * Fetches the current choice only when opened; shares the card's SWR key.
 */
export function TasteSharingControl({ year, scope }: { year: number; scope: WrappedScope | null | undefined }) {
    const [open, setOpen] = useState(false);
    const { data, error, saving, setConsent } = useTasteMatch(year, scope?.serverId, open);
    const [saveError, setSaveError] = useState<string | null>(null);
    const consent = data?.consent;

    const save = async (visibility: TasteVisibility) => {
        setSaveError(null);
        try {
            await setConsent(visibility);
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : "Could not save your choice");
        }
    };

    return (
        <>
            <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={PILL_CLASS}>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                Taste privacy
            </button>
            <Modal isOpen={open} onClose={() => setOpen(false)} title="Taste match privacy" size="sm">
                {error ? (
                    <p className="text-sm text-white/60">{error.message}</p>
                ) : !consent ? (
                    <div className="h-20 animate-pulse rounded-xl bg-white/5 motion-reduce:animate-none" aria-busy="true" />
                ) : consent === "excluded" ? (
                    <div className="space-y-4 text-sm text-white/70">
                        <p>You&apos;re left out of taste matches: nobody is matched with you, and you see no matches.</p>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => save("pseudonymous")}
                            className="w-full rounded-xl bg-white/5 py-3 font-bold text-white transition hover:bg-white/10 disabled:opacity-50"
                        >
                            Join taste matches again
                        </button>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <Switch
                            checked={consent === "named"}
                            onChange={(on) => !saving && save(on ? "named" : "pseudonymous")}
                            label="Show my name in taste matches"
                        />
                        <p className="text-sm text-white/55">
                            When on, everyone with access to {consentAudience(scope)} can see your name in their matches. Off, you
                            appear under a random nickname.
                        </p>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => save("excluded")}
                            className="text-xs text-white/45 underline-offset-2 hover:text-white/75 hover:underline disabled:opacity-50"
                        >
                            Leave me out entirely
                        </button>
                    </div>
                )}
                {saveError && (
                    <p role="alert" className="mt-4 text-sm text-rose-300">
                        {saveError}
                    </p>
                )}
            </Modal>
        </>
    );
}
