"use client";

import { SettingsCard } from "@/features/settings/components/ui/SettingsShell";
import { useLanguage } from "@/components/LanguageContext";
import { useTimeFormat } from "@/lib/time-format-preference";
import type { TimeFormat } from "@/features/dashboard/utils/sessionFacts";

const FORMAT_OPTIONS: { format: TimeFormat; sample: string }[] = [
    { format: "minutes", sample: "130:05" },
    { format: "hours", sample: "2:10:05" },
];

/** "Playback time" — per-browser choice of how Now Playing cards show elapsed/total time. */
export function TimeFormatCard() {
    const { t } = useLanguage();
    const [format, setFormat] = useTimeFormat();

    return (
        <SettingsCard>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div>
                    <h3 className="font-bold text-white">{t("settings.timeFormat")}</h3>
                    <p className="mt-1 text-sm text-white/50">{t("settings.timeFormatDesc")}</p>
                </div>
                <div role="radiogroup" aria-label={t("settings.timeFormat")} className="flex items-center gap-1 rounded-full border border-white/5 bg-white/5 p-1 self-start sm:self-auto">
                    {FORMAT_OPTIONS.map((option) => (
                        <button
                            key={option.format}
                            role="radio"
                            aria-checked={format === option.format}
                            onClick={() => setFormat(option.format)}
                            className={`rounded-full px-3 py-1.5 text-xs font-medium tabular-nums transition-all whitespace-nowrap ${
                                format === option.format ? "bg-amber-500 text-black" : "text-white/60 hover:text-white"
                            }`}
                        >
                            {option.sample}
                        </button>
                    ))}
                </div>
            </div>
        </SettingsCard>
    );
}
