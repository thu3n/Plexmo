import clsx from "clsx";
import type { WrappedTitle } from "@/lib/stats/wrapped";
import { DuotonePoster } from "./DuotonePoster";
import { BODY, MUTED, SMALL } from "./type";

const MAX_LISTED = 4;

/** Compact duotone poster rows for the discovery-style slides. */
export function TitleRows({ titles, className }: { titles: WrappedTitle[]; className?: string }) {
    return (
        <ul className={clsx("space-y-3", className)}>
            {titles.slice(0, MAX_LISTED).map((t) => (
                <li key={t.mediaId} className="flex items-center gap-3">
                    <DuotonePoster thumb={t.thumb} variant="tile" className="h-[15cqw] w-[10cqw]" />
                    <span className="min-w-0 flex-1">
                        <span className={clsx("block truncate font-semibold", BODY)}>{t.title}</span>
                        {t.year && <span className={clsx("block", SMALL, MUTED)}>{t.year}</span>}
                    </span>
                </li>
            ))}
        </ul>
    );
}

/** A row of posters, no words — for slides whose headline already says it. */
export function PosterStrip({ titles, className }: { titles: WrappedTitle[]; className?: string }) {
    return (
        <ul className={clsx("flex gap-[2.5cqw]", className)}>
            {titles.slice(0, MAX_LISTED).map((t) => (
                <li key={t.mediaId} className="w-[20cqw]">
                    <DuotonePoster thumb={t.thumb} variant="tile" className="aspect-[2/3] w-full" />
                    <span className={clsx("mt-1.5 line-clamp-2", SMALL, MUTED)}>{t.title}</span>
                </li>
            ))}
        </ul>
    );
}
