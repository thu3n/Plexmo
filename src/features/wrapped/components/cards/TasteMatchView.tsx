import clsx from "clsx";
import { avatarSrc } from "@/lib/avatar";
import type { TasteConsent, TasteMatch } from "../../lib/taste-api";
import { Display } from "../story/Display";
import { BODY, CHIP, LEAD, MUTED, SMALL } from "../story/type";

/** Presentational body of the taste-match slide: the top match plus the consent footer. */

const SOLID_BUTTON =
    "w-full rounded-full bg-[var(--story-fg)] px-4 py-3 font-semibold text-[color:var(--story-bg)] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--story-fg)]";

function ConsentFooter({ consent, onOpenConsent }: { consent: TasteConsent; onOpenConsent: () => void }) {
    if (consent === "unset") {
        return (
            <div className="mt-6">
                <button type="button" onClick={onOpenConsent} className={clsx(SOLID_BUTTON, BODY)}>
                    Want to see who you match with?
                </button>
                <p className={clsx("mt-2 text-center", SMALL, MUTED)}>You&apos;ll see their name if they&apos;ve also opted in.</p>
            </div>
        );
    }
    return (
        <div className={clsx("mt-6", SMALL, MUTED)}>
            {consent === "named" && <p>Names show only when both of you opted in.</p>}
            <button type="button" onClick={onOpenConsent} className="mt-1 underline underline-offset-2 hover:text-[color:var(--story-fg)]">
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
            {match.named && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarSrc(match.thumb, match.label)} alt="" className="mb-4 h-[22cqw] w-[22cqw] rounded-full object-cover" />
            )}
            <p className={clsx(SMALL, MUTED)}>Your taste twin</p>
            <Display text={match.label} as="h2" className="mt-1 line-clamp-3" />
            <p className={clsx("story-display mt-3 font-black", LEAD)}>{match.scorePct}% match</p>
            {match.sharedGenres.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="Genres you share">
                    {match.sharedGenres.map((genre) => (
                        <li key={genre} className={clsx(CHIP, SMALL)}>
                            {genre}
                        </li>
                    ))}
                </ul>
            )}
            {match.sharedTitles.length > 0 && (
                <div className="mt-4">
                    <p className={clsx(SMALL, MUTED)}>You both watched</p>
                    <ul className={clsx("mt-1 space-y-0.5 font-semibold", BODY)}>
                        {match.sharedTitles.map((title) => (
                            <li key={title} className="truncate">{title}</li>
                        ))}
                    </ul>
                </div>
            )}
            <ConsentFooter consent={consent} onOpenConsent={onOpenConsent} />
        </>
    );
}
