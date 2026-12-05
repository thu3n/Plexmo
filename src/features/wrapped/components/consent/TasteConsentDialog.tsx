"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import type { TasteVisibility } from "../../lib/taste-api";

/**
 * The opt-in question for real names in taste matches. "Not now" gets the
 * initial focus so a reflexive Enter never publishes anyone's name. The
 * Modal handles Escape, the focus trap and returning focus on close.
 */
export function TasteConsentDialog({
    isOpen,
    audience,
    onClose,
    onChoose,
}: {
    isOpen: boolean;
    /** "this server" | "these servers" — who would see the name. */
    audience: string;
    onClose: () => void;
    onChoose: (visibility: TasteVisibility) => Promise<void>;
}) {
    const notNowRef = useRef<HTMLButtonElement>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Runs after the Modal's own focus effect (child effects run first), so this wins.
    useEffect(() => {
        if (isOpen) notNowRef.current?.focus();
    }, [isOpen]);

    const choose = async (visibility: TasteVisibility) => {
        setSaving(true);
        setError(null);
        try {
            await onChoose(visibility);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save your choice");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Show your name in taste matches?" size="md" dismissible={!saving}>
            <div className="space-y-3 text-sm leading-relaxed text-white/70">
                <p>
                    If you turn this on, everyone with access to {audience} can see your name next to theirs when your viewing
                    taste matches, along with the shows you have in common.
                </p>
                <p>If you don&apos;t, matches still work, but you appear under a random nickname.</p>
                <p>You can turn this off any time in Rewind.</p>
            </div>
            {error && (
                <p role="alert" className="mt-4 text-sm text-rose-300">
                    {error}
                </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
                <button
                    ref={notNowRef}
                    type="button"
                    disabled={saving}
                    onClick={() => choose("pseudonymous")}
                    className="flex-1 rounded-xl bg-white/5 py-3 font-bold text-white transition hover:bg-white/10 disabled:opacity-50"
                >
                    Not now
                </button>
                <button
                    type="button"
                    disabled={saving}
                    onClick={() => choose("named")}
                    className="flex-1 rounded-xl bg-amber-500 py-3 font-bold text-slate-900 transition hover:bg-amber-400 disabled:opacity-50"
                >
                    Show my name
                </button>
            </div>
            <button
                type="button"
                disabled={saving}
                onClick={() => choose("excluded")}
                className="mt-4 w-full text-center text-xs text-white/45 underline-offset-2 hover:text-white/70 hover:underline disabled:opacity-50"
            >
                Leave me out of taste matches
            </button>
        </Modal>
    );
}
