import type { SummaryModel, SummaryTitle } from "../../lib/summary-model";
import { streakLabel } from "../../lib/share-image-layout";

/**
 * Presentational year summary — the on-screen twin of the share image. Used
 * by the in-app SummaryCard and the public /share/[token] page, so it takes
 * only the normalized SummaryModel and owns no actions.
 */

function TitleTile({ label, item }: { label: string; item: SummaryTitle | null }) {
    return (
        <div className="min-w-0">
            {item?.poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={item.poster}
                    alt=""
                    className="aspect-[2/3] w-full rounded-xl bg-slate-800 object-cover shadow-lg shadow-black/40"
                />
            ) : (
                <div className="aspect-[2/3] w-full rounded-xl bg-white/5" />
            )}
            <p className="mt-2 text-[10px] uppercase tracking-wide text-white/45">{label}</p>
            <p className="truncate text-sm font-semibold text-white">{item?.title ?? "—"}</p>
        </div>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0 rounded-2xl border border-white/5 bg-white/[0.04] p-3">
            <p className="text-[10px] uppercase tracking-wide text-white/45">{label}</p>
            <p className="mt-1 truncate text-sm font-semibold text-white">{value}</p>
        </div>
    );
}

export function SummaryView({ model, compact = false }: { model: SummaryModel; compact?: boolean }) {
    return (
        <div className="flex min-h-0 flex-col">
            <p className="leading-none">
                <span className="text-5xl font-bold tabular-nums tracking-tight text-amber-300">{model.hours.value}</span>
                <span className="ml-2 text-base font-medium text-white/70">{model.hours.unit} watched</span>
            </p>
            <p className="mt-1 text-xs text-white/55">{model.plays.toLocaleString("en-US")} plays</p>
            <div className={compact ? "mx-auto mt-4 grid w-4/5 grid-cols-2 gap-3" : "mt-5 grid grid-cols-2 gap-4"}>
                <TitleTile label="Top show" item={model.topShow} />
                <TitleTile label="Top movie" item={model.topMovie} />
            </div>
            {model.personality && (
                <p className="mt-4 text-lg font-bold text-amber-300">{model.personality}</p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
                <Stat label="Top genre" value={model.topGenre ?? "—"} />
                <Stat label="Longest streak" value={streakLabel(model.streakDays)} />
            </div>
        </div>
    );
}
