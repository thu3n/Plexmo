import { db } from "../db";
import { MIN_PLAY_PERCENT, MIN_PLAY_SECONDS_FALLBACK } from "./play-thresholds";
import { longestRun, type DayRun } from "./streaks";
import { LOCAL, PLAY_KEY, QUALIFIED, SECONDS, serverClause, type WrappedWhere } from "./wrapped-sql";

/**
 * Calendar habits for Wrapped: plays/seconds per weekday and the longest
 * streak of consecutive qualified days inside the year (local time). A streak
 * that started last December only counts its days in this year — the recap
 * is about this year.
 */

const DAYS_PER_WEEK = 7;

export type WrappedWeekday = { plays: number[]; seconds: number[] };
export type WrappedStreak = DayRun;

type WeekdayRow = { weekday: number; plays: number; seconds: number };

/** `filter` is the user's year filter (alias `h`). Index 0 = Sunday, as strftime('%w'). */
export const getWrappedWeekday = ({ where, args }: WrappedWhere): WrappedWeekday => {
    const rows = db.prepare(`
        SELECT CAST(${LOCAL("%w")} AS INTEGER) AS weekday,
               COUNT(DISTINCT CASE WHEN ${QUALIFIED} THEN ${PLAY_KEY} END) AS plays,
               COALESCE(SUM(${SECONDS}), 0) AS seconds
        FROM activity_history h WHERE ${where}
        GROUP BY weekday
    `).all(...args) as WeekdayRow[];
    const plays = Array.from({ length: DAYS_PER_WEEK }, () => 0);
    const seconds = Array.from({ length: DAYS_PER_WEEK }, () => 0);
    for (const r of rows) {
        plays[r.weekday] = r.plays;
        seconds[r.weekday] = r.seconds;
    }
    return { plays, seconds };
};

/**
 * Same day qualification as the streak leaderboard (streaks.ts): summed
 * playback reaches the fallback threshold or any row reached MIN_PLAY_PERCENT.
 */
export const getWrappedLongestStreak = (
    userId: string,
    since: number,
    until: number,
    allowedServerIds: string[] | undefined,
): WrappedStreak | null => {
    const scope = serverClause("h.serverId", allowedServerIds);
    const rows = db.prepare(`
        SELECT day FROM (
            SELECT ${LOCAL("%Y-%m-%d")} AS day,
                   SUM(${SECONDS}) AS play_secs,
                   MAX(h.percent_complete) AS best_pct
            FROM activity_history h
            WHERE h.userId = ? AND h.startTime >= ? AND h.startTime < ?${scope.where}
            GROUP BY day
        )
        WHERE best_pct >= ${MIN_PLAY_PERCENT} OR play_secs >= ${MIN_PLAY_SECONDS_FALLBACK}
        ORDER BY day
    `).all(userId, since, until, ...scope.args) as { day: string }[];
    return longestRun(rows.map((r) => r.day));
};
