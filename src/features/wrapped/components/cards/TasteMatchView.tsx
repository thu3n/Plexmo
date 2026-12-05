import { avatarSrc } from "@/lib/avatar";
import type { TasteConsent, TasteMatch } from "../../lib/taste-api";

/** Presentational body of the taste-match card: the top match plus the consent footer. */

function ConsentFooter({ consent, onOpenConsent }: { consent: TasteConsent; onOpenConsent: () => void }) {
    if (consent === "unset") {
        return (
            <div className="text-center">
                <button
                    type="button"
                    onClick={onOpenConsent}
                    className="w-full rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
                >
                    Want to see who you match with?
                </button>
                <p className="mt-2 text-[11px] text-white/45">You&apos;ll see their name if they&apos;ve also opted in.</p>
            </div>
        );
    }
    return (
        <div className="text-center text-[11px] text-white/45">
            {consent === "named" && <p>Names show only when both of you opted in.</p>}
            <button type="button" onClick={onOpenConsent} className="mt-1 underline-offset-2 hover:text-white/75 hover:underline">
                Change sharing
            </button>
        </div>
    );
}

export function TasteMatchView({
    match,
    consent,
    onOpenConsent,
}: {
    match: TasteMatch;
    consent: TasteConsent;
    onOpenConsent: () => void;
}) {
    return (
        <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
                <p className="text-sm text-white/60">Your taste twin</p>
                {match.named && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={avatarSrc(match.thumb, match.label)}
                        alt=""
                        className="mt-4 h-16 w-16 rounded-full bg-slate-800 object-cover shadow-lg shadow-black/40"
                    />
                )}
                <p className="mt-3 line-clamp-2 text-3xl font-bold tracking-tight text-white">{match.label}</p>
                <p className="mt-2 text-lg font-semibold tabular-nums text-amber-300">{match.scorePct}% match</p>
                {match.sharedGenres.length > 0 && (
                    <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Genres you share">
                        {match.sharedGenres.map((genre) => (
                            <li key={genre} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
                                {genre}
                            </li>
                        ))}
                    </ul>
                )}
                {match.sharedTitles.length > 0 && (
                    <div className="mt-5">
                        <p className="text-[10px] uppercase tracking-wide text-white/45">You both watched</p>
                        <ul className="mt-1 space-y-0.5 text-sm text-white/80">
                            {match.sharedTitles.map((title) => (
                                <li key={title} className="truncate">{title}</li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
            <ConsentFooter consent={consent} onOpenConsent={onOpenConsent} />
        </>
    );
}
