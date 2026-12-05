"use client";

import { SettingsSection } from "@/features/settings/components/ui/SettingsShell";
import { useLanguage } from "@/components/LanguageContext";
import { RewindSettingsPanel } from "@/features/settings/components/rewind/RewindSettingsPanel";

export default function RewindSettingsPage() {
    const { t } = useLanguage();

    return (
        <div className="space-y-8">
            <SettingsSection title={t("settings.rewind")} description={t("rewind.settings.description")}>
                <RewindSettingsPanel />
            </SettingsSection>
        </div>
    );
}
