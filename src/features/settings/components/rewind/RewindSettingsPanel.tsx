"use client";

import { SettingsCard } from "@/features/settings/components/ui/SettingsShell";
import { Switch } from "@/features/notifications/components/Switch";
import { errorMessage, useFeedback } from "@/components/ui/Feedback";
import { useLanguage } from "@/components/LanguageContext";
import type { WrappedScopeMode, WrappedSettings } from "@/lib/stats/wrapped-settings";
import { useRewindSettings } from "../../hooks/useRewindSettings";
import { ResetConsentsCard } from "./ResetConsentsCard";

/** The API's 403 body for non-owners (fetchJsonOrThrow surfaces it as the message). */
const FORBIDDEN = "Forbidden";
/** A scope choice only exists with more than one server. */
const MIN_SERVERS_FOR_SCOPE = 2;

const SCOPE_OPTIONS: { mode: WrappedScopeMode; labelKey: string }[] = [
    { mode: "combined", labelKey: "rewind.settings.scopeCombined" },
    { mode: "per_server", labelKey: "rewind.settings.scopePerServer" },
];

function SettingRow({ title, help, control }: { title: string; help: string; control: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div>
                <h3 className="font-bold text-white">{title}</h3>
                <p className="mt-1 text-sm text-white/50">{help}</p>
            </div>
            <div className="self-start sm:self-auto">{control}</div>
        </div>
    );
}

/** The switch carries the setting's name, so screen readers announce "Taste match, switch, on". */
function SwitchRow({ label, help, checked, onChange }: { label: string; help: string; checked: boolean; onChange: (on: boolean) => void }) {
    return (
        <SettingsCard>
            <Switch checked={checked} onChange={onChange} label={label} />
            <p className="mt-2 text-sm text-white/50">{help}</p>
        </SettingsCard>
    );
}

/** /settings/rewind — owner-only Rewind switches backed by /api/settings/wrapped. */
export function RewindSettingsPanel() {
    const { t } = useLanguage();
    const { toast } = useFeedback();
    const { settings, error, serverCount, update, resetConsents } = useRewindSettings();

    if (error) {
        return (
            <SettingsCard>
                <p className="text-sm text-white/60">{error.message === FORBIDDEN ? t("rewind.settings.ownerOnly") : error.message}</p>
            </SettingsCard>
        );
    }
    if (!settings) return <SettingsCard className="h-40 animate-pulse">{null}</SettingsCard>;

    const save = async (patch: Partial<WrappedSettings>) => {
        try {
            await update(patch);
            toast(t("rewind.settings.saved"));
        } catch (err) {
            toast(errorMessage(err, t("rewind.settings.saveError")), "error");
        }
    };

    return (
        <div className="grid gap-6">
            {serverCount !== null && serverCount >= MIN_SERVERS_FOR_SCOPE && (
                <SettingsCard>
                    <SettingRow
                        title={t("rewind.settings.scope")}
                        help={t("rewind.settings.scopeHelp")}
                        control={
                            <div role="radiogroup" aria-label={t("rewind.settings.scope")} className="flex items-center gap-1 rounded-full border border-white/5 bg-white/5 p-1">
                                {SCOPE_OPTIONS.map((option) => (
                                    <button
                                        key={option.mode}
                                        type="button"
                                        role="radio"
                                        aria-checked={settings.scopeMode === option.mode}
                                        onClick={() => settings.scopeMode !== option.mode && save({ scopeMode: option.mode })}
                                        className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                                            settings.scopeMode === option.mode ? "bg-amber-500 text-black" : "text-white/60 hover:text-white"
                                        }`}
                                    >
                                        {t(option.labelKey)}
                                    </button>
                                ))}
                            </div>
                        }
                    />
                </SettingsCard>
            )}
            <SwitchRow
                label={t("rewind.settings.taste")}
                help={t("rewind.settings.tasteHelp")}
                checked={settings.tasteEnabled}
                onChange={(on) => save({ tasteEnabled: on })}
            />
            <SwitchRow
                label={t("rewind.settings.sharing")}
                help={t("rewind.settings.sharingHelp")}
                checked={settings.sharingEnabled}
                onChange={(on) => save({ sharingEnabled: on })}
            />
            <ResetConsentsCard onReset={resetConsents} />
        </div>
    );
}
