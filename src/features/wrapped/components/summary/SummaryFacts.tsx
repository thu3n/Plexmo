import clsx from "clsx";
import type { SummaryModel } from "../../lib/summary-model";
import { streakLabel } from "../../lib/share-image-layout";
import { BODY, HAIRLINE, MUTED, SMALL } from "../story/type";

/**
 * The year at a glance as a ruled list, sized for the story's last slide
 * (the poster-led SummaryView stays on the landing page and share page).
 */
export function SummaryFacts({ model }: { model: SummaryModel }) {
    const facts: [string, string][] = [
        ["Watched", `${model.hours.value} ${model.hours.unit}, ${model.plays.toLocaleString("en-US")} plays`],
        ["Top show", model.topShow?.title ?? "—"],
        ["Top movie", model.topMovie?.title ?? "—"],
        ["Top genre", model.topGenre ?? "—"],
        ["Longest streak", streakLabel(model.streakDays)],
        ...(model.personality ? [["You were", model.personality] as [string, string]] : []),
    ];
    return (
        <dl className={clsx("divide-y border-y", HAIRLINE, "divide-[color-mix(in_srgb,var(--story-fg)_30%,transparent)]")}>
            {facts.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className={clsx("shrink-0", SMALL, MUTED)}>{label}</dt>
                    <dd className={clsx("min-w-0 truncate text-right font-semibold", BODY)}>{value}</dd>
                </div>
            ))}
        </dl>
    );
}
