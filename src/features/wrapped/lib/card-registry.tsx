import type { ReactNode } from "react";
import type { StoryCardKey, StoryContext } from "./story-cards";
import { CLIMAX_TEASER_MS, LIST_SLIDE_MS, ONE_BEAT, TWO_BEATS, countdownBeats, slideDuration } from "./story-timing";
import { COUNTDOWN_MAX } from "./story-countdown";
import type { SlideSchedule } from "../hooks/useStoryPlayer";
import { IntroCard, RhythmCard, TimeCard } from "../components/cards/TimeCards";
import { BingeCard, TopTitlesCard } from "../components/cards/TitleCards";
import { DevicesCard, GenresCard } from "../components/cards/TasteCards";
import { StreakCard, WeekdayCard } from "../components/cards/HabitCards";
import { DecadeCard, DiscoveriesCard, FirstPlayCard, OnlyYouCard } from "../components/cards/DiscoveryCards";
import { ServerYearCard, YoYCard } from "../components/cards/ComparisonCards";
import { PeopleCard } from "../components/cards/PeopleCard";
import { PersonalityCard } from "../components/cards/PersonalityCard";
import { SummarySlide } from "../components/cards/SummaryCard";
import { TasteMatchCard } from "../components/cards/TasteMatchCard";

/**
 * Story card registry: one entry per StoryCardKey with the title announced to
 * screen readers, the markup, and its timing. Whether a card shows at all is
 * decided in story-cards.ts (buildStoryCards), so `render` may assume its
 * data exists — the null guards only satisfy the types.
 */
export type CardEntry = {
    /** Spoken in the "Card X of Y: <title>" live announcement. */
    title: string;
    render: (ctx: StoryContext) => ReactNode;
    /** Beat start times (ms); default teaser → payoff. */
    beats?: (ctx: StoryContext) => readonly number[];
    /** Base slide duration (ms); default DEFAULT_SLIDE_MS. */
    duration?: number;
    /** False: the slide waits for the viewer. */
    autoAdvance?: false;
};

const topCount = (n: number) => Math.min(n, COUNTDOWN_MAX);

export const CARD_REGISTRY: Record<StoryCardKey, CardEntry> = {
    intro: { title: "Your year", render: ({ data }) => <IntroCard data={data} /> },
    time: { title: "Time well spent", render: ({ data }) => <TimeCard data={data} /> },
    shows: {
        title: "Your top shows",
        render: ({ data }) => <TopTitlesCard noun="show" titles={data.topShows} />,
        beats: ({ data }) => countdownBeats(topCount(data.topShows.length)),
        duration: LIST_SLIDE_MS,
    },
    movies: {
        title: "Your top movies",
        render: ({ data }) => <TopTitlesCard noun="movie" titles={data.topMovies} />,
        beats: ({ data }) => countdownBeats(topCount(data.topMovies.length)),
        duration: LIST_SLIDE_MS,
    },
    people: { title: "Familiar faces", render: ({ data }) => data.cast && <PeopleCard cast={data.cast} /> },
    binge: { title: "Longest binge", render: ({ data }) => data.longestBinge && <BingeCard binge={data.longestBinge} /> },
    streak: { title: "Longest streak", render: ({ data }) => data.longestStreak && <StreakCard streak={data.longestStreak} /> },
    weekday: { title: "Your week", render: ({ data }) => <WeekdayCard weekday={data.weekday} /> },
    rhythm: { title: "Your rhythm", render: ({ data }) => <RhythmCard data={data} /> },
    decade: {
        title: "Favourite decade",
        render: ({ data }) => data.favouriteDecade && <DecadeCard decade={data.favouriteDecade} />,
    },
    discoveries: { title: "New discoveries", render: ({ data }) => <DiscoveriesCard discoveries={data.discoveries} /> },
    firstPlay: {
        title: "Where it all started",
        render: ({ data }) => data.firstPlay && <FirstPlayCard firstPlay={data.firstPlay} />,
    },
    onlyYou: { title: "Only you", render: ({ data }) => <OnlyYouCard titles={data.onlyYou} />, duration: LIST_SLIDE_MS },
    yoy: {
        title: "Versus last year",
        render: ({ data }) => {
            const deltaPct = data.yoy?.deltaPct;
            return data.yoy && deltaPct != null && <YoYCard yoy={{ ...data.yoy, deltaPct }} year={data.year} />;
        },
    },
    devices: { title: "Where you watched", render: ({ data }) => <DevicesCard devices={data.devices} /> },
    genres: { title: "Your genres", render: ({ data }) => data.genres && <GenresCard genres={data.genres} /> },
    serverYear: {
        title: "The server's year",
        render: ({ serverSummary }) => serverSummary && <ServerYearCard summary={serverSummary} />,
    },
    taste: {
        title: "Taste match",
        render: ({ data, scope, isNear, setCardHidden }) => (
            <TasteMatchCard
                year={data.year}
                scope={scope}
                near={isNear?.("taste") ?? false}
                onHiddenChange={(hidden) => setCardHidden?.("taste", hidden)}
            />
        ),
        duration: LIST_SLIDE_MS,
    },
    personality: {
        title: "Your viewing personality",
        render: ({ data }) => data.personality && <PersonalityCard personality={data.personality} />,
        beats: () => [CLIMAX_TEASER_MS],
        duration: LIST_SLIDE_MS,
    },
    outro: {
        title: "Summary",
        render: ({ data, features, scope }) => <SummarySlide data={data} sharing={!!features?.sharing} serverId={scope?.serverId ?? null} />,
        beats: () => ONE_BEAT,
        autoAdvance: false,
    },
};

/** Timing for one card, defaults filled in. */
export const cardSchedule = (key: StoryCardKey, ctx: StoryContext): SlideSchedule => {
    const entry = CARD_REGISTRY[key];
    const beats = entry.beats?.(ctx) ?? TWO_BEATS;
    return { beats, duration: slideDuration(beats, entry.duration), autoAdvance: entry.autoAdvance !== false };
};
