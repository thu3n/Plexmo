"use client";

import { useState } from "react";
import type { CastEntry, WrappedCast } from "@/lib/stats/wrapped-cast";
import { castPortraitUrl, initials } from "../../lib/rewind-format";
import { StoryCard } from "./StoryCard";

const MAX_DIRECTORS = 2;
const MAX_ACTORS = 3;

/** Fixed-size round portrait; initials when there is no image or it fails to load. */
function Portrait({ person }: { person: CastEntry }) {
    const [failed, setFailed] = useState(false);
    const src = castPortraitUrl(person.thumb);
    if (!src || failed) {
        return (
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white/70">
                {initials(person.name)}
            </span>
        );
    }
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={src}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-11 w-11 shrink-0 rounded-full bg-slate-800 object-cover"
        />
    );
}

function PeopleList({ label, people }: { label: string; people: CastEntry[] }) {
    if (people.length === 0) return null;
    return (
        <div>
            <p className="text-[11px] uppercase tracking-wide text-white/45">{label}</p>
            <ul className="mt-2 space-y-2">
                {people.map((p) => (
                    <li key={p.name} className="flex items-center gap-3">
                        <Portrait person={p} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-white">{p.name}</p>
                            <p className="text-[11px] text-white/50">
                                {p.titles} {p.titles === 1 ? "title" : "titles"}
                            </p>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function PeopleCard({ cast }: { cast: WrappedCast }) {
    const lead = cast.actors[0] ?? cast.directors[0];
    return (
        <StoryCard eyebrow="Familiar faces" tone="rose">
            <p className="text-sm text-white/60">You spent the most time with</p>
            <p className="mt-1 line-clamp-2 text-3xl font-bold tracking-tight text-white">{lead.name}</p>
            <div className="mt-auto space-y-4">
                <PeopleList label="Directors" people={cast.directors.slice(0, MAX_DIRECTORS)} />
                <PeopleList label="Actors" people={cast.actors.slice(0, MAX_ACTORS)} />
            </div>
        </StoryCard>
    );
}
