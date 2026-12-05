import type { PersonalityId } from "@/lib/stats/wrapped-personality";

/**
 * Archetype name + one-sentence blurb for every personality the backend can
 * pick. A Record keyed by PersonalityId so a new archetype fails type-checking
 * until it has copy.
 */
export type PersonalityCopy = { name: string; blurb: string };

export const PERSONALITY_COPY: Record<PersonalityId, PersonalityCopy> = {
    night_owl: { name: "The Night Owl", blurb: "Your best viewing happened long after everyone else went to bed." },
    early_bird: { name: "The Early Bird", blurb: "You pressed play while the coffee was still brewing." },
    binge_machine: { name: "The Binge Machine", blurb: "\"Just one more episode\" was never just one more." },
    streak_keeper: { name: "The Streak Keeper", blurb: "Day after day, you showed up and kept the streak alive." },
    completionist: { name: "The Completionist", blurb: "If you started it, you finished it, credits and all." },
    sampler: { name: "The Sampler", blurb: "You tasted a little of everything and kept only what you loved." },
    time_traveller: { name: "The Time Traveller", blurb: "The classics were your comfort zone this year." },
    trendsetter: { name: "The Trendsetter", blurb: "You were watching the new stuff before anyone else caught on." },
    genre_loyalist: { name: "The Genre Loyalist", blurb: "You know exactly what you like, and you stuck with it." },
    explorer: { name: "The Explorer", blurb: "Your watchlist crossed more genres than most people visit in a lifetime." },
    weekend_warrior: { name: "The Weekend Warrior", blurb: "Weekdays were for life; weekends were for the screen." },
    all_rounder: { name: "The All-Rounder", blurb: "A little of everything, at every hour: you defy a single label." },
};

export const personalityCopy = (id: PersonalityId): PersonalityCopy => PERSONALITY_COPY[id];
