import clsx from "clsx";
import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedGenre } from "@/lib/stats/wrapped-genres";
import { formatDuration, normalize } from "../../lib/wrapped-format";
import { DISPLAY_SIZE } from "../../lib/story-countdown";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { useSlide } from "../story/story-context";
import { BODY, MUTED, SMALL } from "../story/type";

const MIN_BAR = 0.03;

function DeviceBars({ devices }: { devices: WrappedData["devices"] }) {
    const { animate } = useSlide();
    const widths = normalize(devices.map((d) => d.seconds));
    return (
        <ul className="mt-8 space-y-3">
            {devices.map((d, i) => (
                <li key={d.name}>
                    <div className={clsx("flex items-baseline justify-between gap-3", SMALL)}>
                        <span className="truncate font-semibold">{d.name}</span>
                        <span className={clsx("shrink-0 tabular-nums", MUTED)}>{formatDuration(d.seconds)}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-[color-mix(in_srgb,var(--story-fg)_18%,transparent)]">
                        <div
                            className={clsx(
                                "h-full origin-left rounded-full",
                                i === 0 ? "bg-[var(--story-fg)]" : "bg-[color-mix(in_srgb,var(--story-fg)_50%,transparent)]",
                                animate && "story-grow-x",
                            )}
                            style={{ width: `${Math.max(widths[i], MIN_BAR) * 100}%` }}
                        />
                    </div>
                </li>
            ))}
        </ul>
    );
}

export function DevicesCard({ devices }: { devices: WrappedData["devices"] }) {
    const [top] = devices;
    return (
        <Slide>
            <Teaser>One screen did most of the work.</Teaser>
            <Payoff className="mt-auto">
                <Display text={top.name} as="h2" className="line-clamp-3" />
                <p className={clsx("mt-3", BODY)}>{formatDuration(top.seconds)} of watching on this one.</p>
                {devices.length > 1 && <DeviceBars devices={devices} />}
            </Payoff>
        </Slide>
    );
}

/** Runner-up genres step down the display scale. */
const RUNNER_UP_SIZES = [DISPLAY_SIZE.sm, "text-[10cqw]", "text-[8cqw]", "text-[7cqw]"];

export function GenresCard({ genres }: { genres: WrappedGenre[] }) {
    const [top, ...rest] = genres;
    return (
        <Slide>
            <Teaser>You had a type.</Teaser>
            <Payoff className="mt-auto">
                <Display text={top.genre} as="h2" />
                <ul className="mt-4 space-y-2">
                    {rest.map((g, i) => (
                        <li key={g.genre} className={clsx("story-display font-bold", MUTED, RUNNER_UP_SIZES[i] ?? RUNNER_UP_SIZES[RUNNER_UP_SIZES.length - 1])}>
                            {g.genre}
                        </li>
                    ))}
                </ul>
            </Payoff>
        </Slide>
    );
}
