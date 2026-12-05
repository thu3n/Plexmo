"use client";

import { useState } from "react";
import { SettingsCard } from "@/features/settings/components/ui/SettingsShell";
import { errorMessage, useFeedback } from "@/components/ui/Feedback";
import { useLanguage } from "@/components/LanguageContext";

/** Owner escape hatch: every viewer's taste-match consent back to the nickname default. */
export function ResetConsentsCard({ onReset }: { onReset: () => Promise<number> }) {
    const { t } = useLanguage();
    const { confirm, toast } = useFeedback();
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<string | null>(null);

    const reset = async () => {
        const ok = await confirm({
            title: t("rewind.settings.resetConsentsConfirmTitle"),
            message: t("rewind.settings.resetConsentsConfirm"),
            confirmLabel: t("rewind.settings.resetConsentsConfirmLabel"),
            destructive: true,
        });
        if (!ok) return;
        setBusy(true);
        try {
            const count = await onReset();
            const message = t("rewind.settings.resetConsentsDone", { count: count.toLocaleString("en-US") });
            setResult(message);
            toast(message);
        } catch (err) {
            toast(errorMessage(err, t("rewind.settings.resetConsentsError")), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <SettingsCard>
            <h3 className="font-bold text-white">{t("rewind.settings.resetConsents")}</h3>
            <p className="mt-1 text-sm text-white/50">{t("rewind.settings.resetConsentsHelp")}</p>
            <button
                type="button"
                onClick={reset}
                disabled={busy}
                className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm font-bold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
                {t("rewind.settings.resetConsentsButton")}
            </button>
            {/* The toast announces it; this line keeps the count visible afterwards. */}
            {result && <p className="mt-2 text-sm text-white/60">{result}</p>}
        </SettingsCard>
    );
}
