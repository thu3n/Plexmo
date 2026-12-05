import { db } from "../db";
import { getTopMovies, getTopShows } from "./home-stats";
import { resolveMediaThumbs, type ThumbRef } from "./media-thumbs";
import { statsScopeKey } from "./stats-cache";
import type { Binge } from "./wrapped-binge";
import {
    getBusiestDay, getDevices, getHourlyPlays, getLongestBinge, getMonthlySeconds, getTotals, peakIndex,
    type WrappedBusiestDay, type WrappedDevice, type WrappedTotals,
} from "./wrapped-basics";
import { getWrappedLongestStreak, getWrappedWeekday, type WrappedStreak, type WrappedWeekday } from "./wrapped-calendar";
import { getWrappedCast, type WrappedCast } from "./wrapped-cast";
import { getWrappedGenres, type WrappedGenre } from "./wrapped-genres";
import {
    getWrappedDiscoveries, getWrappedFirstPlay, getWrappedYoY,
    type WrappedDiscoveries, type WrappedFirstPlay, type WrappedYoY,
} from "./wrapped-history";
import { getWrappedRank, type WrappedRank } from "./wrapped-people";
import { scorePersonality, type WrappedPersonality } from "./wrapped-personality";
import { buildWrappedSignals } from "./wrapped-signals";
import { QUALIFIED, wrappedWhere, yearBounds } from "./wrapped-sql";
import { toWrappedTitles, type TitleRow, type WrappedTitle } from "./wrapped-titles";
import { getUserYearTitles, getWrappedUnique, type WrappedDecade } from "./wrapped-unique";

/**
 * Plexmo Wrapped ("Rewind" in the UI): one user's year in review. This module
 * only orchestrates; each card's data lives in its own wrapped-*.ts module.
 * Watch time counts every row; play counts and rankings use the qualified-play
 * gate of the statistics page. Buckets are local time.
 */

export { yearBounds };
export type { WrappedTitle };

const TOP_TITLES = 5;

export type WrappedData = {
    userId: string;
    userName: string;
    year: number;
    totals: WrappedTotals;
    topMovies: WrappedTitle[];
    topShows: WrappedTitle[];
    longestBinge: (Binge & { thumb: ThumbRef | null }) | null;
    busiestDay: WrappedBusiestDay | null;
    busiestMonth: { month: number; seconds: number } | null;
    favouriteHour: { hour: number; plays: number } | null;
    /** Watch seconds per month, index 0 = January. */
    monthlySeconds: number[];
    /** Plays started per local hour, index 0 = 00:00. */
    hourlyPlays: number[];
    devices: WrappedDevice[];
    /** null when genre data is unavailable (see wrapped-genres.ts). */
    genres: WrappedGenre[] | null;
    rank: WrappedRank | null;
    longestStreak: WrappedStreak | null;
    /** Index 0 = Sunday. */
    weekday: WrappedWeekday;
    firstPlay: WrappedFirstPlay | null;
    yoy: WrappedYoY | null;
    /** Max 5; [] when fewer than 2 people watched anything in scope. */
    onlyYou: WrappedTitle[];
    favouriteDecade: WrappedDecade | null;
    discoveries: WrappedDiscoveries;
    personality: WrappedPersonality | null;
    cast: WrappedCast | null;
};

export type WrappedParams = {
    userId: string;
    year: number;
    allowedServerIds?: string[];
    /** Effective scope + mode (wrapped-scope.ts) for year-wide caches; defaults to the server scope. */
    scopeKey?: string;
    /** Injectable clock for the year-over-year basis. */
    now?: number;
};

const userName = (userId: string): string => {
    const row = db.prepare(`
        SELECT COALESCE(
          (SELECT title FROM user_identities WHERE accountId = ?),
          (SELECT user FROM activity_history WHERE userId = ? ORDER BY startTime DESC LIMIT 1)
        ) AS name
    `).get(userId, userId) as { name: string | null };
    return row.name ?? userId;
};

type TopRow = Omit<TitleRow, "seconds"> & { duration: number | null };
const asTitleRows = (rows: TopRow[]): TitleRow[] => rows.map((r) => ({ ...r, seconds: r.duration }));

export const getWrapped = ({ userId, year, allowedServerIds, scopeKey, now = Date.now() }: WrappedParams): WrappedData => {
    const { since, until } = yearBounds(year);
    const filter = wrappedWhere(since, until, allowedServerIds, userId);
    const cacheScope = scopeKey ?? statsScopeKey(allowedServerIds);
    const topFilter = { since, until, allowedServerIds, userId, limit: TOP_TITLES };

    const totals = getTotals(filter);
    const topMovies = asTitleRows(getTopMovies(topFilter) as TopRow[]);
    const topShows = asTitleRows(getTopShows(topFilter) as TopRow[]);
    const binge = getLongestBinge(filter);
    const monthlySeconds = getMonthlySeconds(filter);
    const hourlyPlays = getHourlyPlays(filter);
    const weekday = getWrappedWeekday(filter);
    const longestStreak = getWrappedLongestStreak(userId, since, until, allowedServerIds);
    const titles = getUserYearTitles(filter);

    const thumbs = resolveMediaThumbs(
        [...topMovies, ...topShows].map((r) => r.mediaId).concat(binge ? [binge.showMediaId] : []),
        allowedServerIds,
    );
    const peakMonth = peakIndex(monthlySeconds);
    const peakHour = peakIndex(hourlyPlays);
    const signals = buildWrappedSignals({
        year,
        filter,
        qualifiedPlays: totals.plays,
        hourlyPlays,
        weekdaySeconds: weekday.seconds,
        longestBingeEpisodes: binge?.episodes ?? 0,
        longestStreakDays: longestStreak?.days ?? 0,
        titles,
    });

    return {
        userId,
        userName: userName(userId),
        year,
        totals,
        topMovies: toWrappedTitles(topMovies, thumbs),
        topShows: toWrappedTitles(topShows, thumbs),
        longestBinge: binge ? { ...binge, thumb: thumbs.get(binge.showMediaId) ?? null } : null,
        busiestDay: getBusiestDay(filter),
        busiestMonth: peakMonth >= 0 ? { month: peakMonth + 1, seconds: monthlySeconds[peakMonth] } : null,
        favouriteHour: peakHour >= 0 ? { hour: peakHour, plays: hourlyPlays[peakHour] } : null,
        monthlySeconds,
        hourlyPlays,
        devices: getDevices(filter),
        genres: getWrappedGenres(`${filter.where} AND ${QUALIFIED}`, filter.args),
        rank: totals.seconds > 0 ? getWrappedRank(userId, since, until, allowedServerIds) : null,
        longestStreak,
        weekday,
        firstPlay: getWrappedFirstPlay(userId, until, allowedServerIds),
        yoy: getWrappedYoY(userId, year, totals.seconds, allowedServerIds, now),
        ...getWrappedUnique(titles, since, until, allowedServerIds, cacheScope),
        discoveries: getWrappedDiscoveries(userId, year, allowedServerIds),
        personality: scorePersonality(signals),
        cast: getWrappedCast(filter, allowedServerIds),
    };
};
