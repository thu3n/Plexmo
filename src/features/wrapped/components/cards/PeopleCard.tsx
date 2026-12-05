"use client";

import { useState } from "react";
import clsx from "clsx";
import type { CastEntry, WrappedCast } from "@/lib/stats/wrapped-cast";
import { castPortraitUrl, initials } from "../../lib/rewind-format";
import { STORY_FIELDS } from "../../lib/story-fields";
import { Slide } from "../story/Slide";
import { Teaser } from "../story/Teaser";
import { Payoff } from "../story/Payoff";
import { Display } from "../story/Display";
import { useSlide } from "../story/story-context";
import { MUTED, SMALL } from "../story/type";

const MAX_DIRECTORS = 2;
const MAX_ACTORS = 3;
const MAX_SUPPORTING = 4;

type Person = CastEntry & { role: "actor" | "director" };

/** Duotone portrait pressed into the field like the posters; initials when there is no image. */
function Portrait({ person, className }: { person: CastEntry; className: string }) {
    const { field } = useSlide();
    const [failed, setFailed] = useState(false);
    const src = castPortraitUrl(person.thumb);
    const box = clsx("shrink-0 overflow-hidden bg-[color-mix(in_srgb,var(--story-fg)_16%,var(--story-bg))]", className);
    if (!src || failed) {
        return (
            <span aria-hidden className={clsx(box, "story-display flex items-center justify-center font-black")}>
                {initials(person.name)}
            </span>
        );
    }
    return (
        <span aria-hidden className={box}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src={src}
                alt=""
                loading="lazy"
                onError={() => setFailed(true)}
                className={clsx(
                    "h-full w-full object-cover grayscale contrast-125",
                    STORY_FIELDS[field].tone === "light" ? "mix-blend-multiply" : "mix-blend-screen",
                )}
            />
        </span>
    );
}

const titlesLabel = (n: number) => `${n} ${n === 1 ? "title" : "titles"}`;

export function PeopleCard({ cast }: { cast: WrappedCast }) {
    const people: Person[] = [
        ...cast.actors.slice(0, MAX_ACTORS).map((p) => ({ ...p, role: "actor" as const })),
        ...cast.directors.slice(0, MAX_DIRECTORS).map((p) => ({ ...p, role: "director" as const })),
    ];
    const [lead, ...rest] = people;
    if (!lead) return null;
    return (
        <Slide>
            <Teaser>These faces kept showing up.</Teaser>
            <Payoff className="mt-auto">
                <Portrait person={lead} className="h-[44cqw] w-[36cqw] rounded-[4cqw] text-[14cqw]" />
                <Display text={lead.name} as="h2" className="mt-4 line-clamp-3" />
                <p className={clsx("mt-2", SMALL, MUTED)}>
                    {lead.role === "director" ? "Directed" : "In"} {titlesLabel(lead.titles)} you watched
                </p>
                {rest.length > 0 && (
                    <ul className="mt-6 grid grid-cols-4 gap-3">
                        {rest.slice(0, MAX_SUPPORTING).map((p) => (
                            <li key={`${p.role}-${p.name}`} className="min-w-0">
                                <Portrait person={p} className="aspect-square w-full rounded-full text-[6cqw]" />
                                <p className={clsx("mt-1.5 line-clamp-2 break-words font-semibold", SMALL)}>{p.name}</p>
                                <p className={clsx(SMALL, MUTED)}>{p.role}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </Payoff>
        </Slide>
    );
}
