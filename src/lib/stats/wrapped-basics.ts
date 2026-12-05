import { db } from "../db";
import { findLongestBinge, type Binge, type BingeRow } from "./wrapped-binge";
import { LOCAL, PLAY_KEY, QUALIFIED, SECONDS, type WrappedWhere } from "./wrapped-sql";

/**
 * The original Wrapped aggregates over one user's year filter (alias `h`):
 * totals, longest binge, busiest day, month/hour histograms and devices.
 */

const TOP_DEVICES = 5;
const HOURS_PER_DAY = 24;
const MONTHS_PER_YEAR = 12;

export type WrappedTotals = { plays: number; seconds: number; activeDays: number; titles: number };
export type WrappedBusiestDay = { date: string; seconds: number; plays: number };
export type WrappedDevice = { name: string; plays: number; seconds: number };

export const getTotals = ({ where, args }: WrappedWhere): WrappedTotals =>
    db.prepare(`
        SELECT
          COUNT(DISTINCT CASE WHEN ${QUALIFIED} THEN ${PLAY_KEY} END) AS plays,
          COALESCE(SUM(${SECONDS}), 0) AS seconds,
          COUNT(DISTINCT ${LOCAL("%Y-%m-%d")}) AS activeDays,
          COUNT(DISTINCT CASE WHEN ${QUALIFIED} THEN h.mediaId END) AS titles
        FROM activity_history h WHERE ${where}
    `).get(...args) as WrappedTotals;

export const getLongestBinge = ({ where, args }: WrappedWhere): Binge | null => {
    const rows = db.prepare(`
        SELECT h.startTime, h.stopTime, h.mediaId, e.showMediaId, p.title AS showTitle, ${SECONDS} AS seconds
        FROM activity_history h
        JOIN media_items e ON h.mediaId = e.id AND e.showMediaId IS NOT NULL
        JOIN media_items p ON e.showMediaId = p.id
        WHERE ${where} AND ${QUALIFIED}
        ORDER BY h.startTime
    `).all(...args) as BingeRow[];
    return findLongestBinge(rows);
};

export const getBusiestDay = ({ where, args }: WrappedWhere): WrappedBusiestDay | null =>
    (db.prepare(`
        SELECT ${LOCAL("%Y-%m-%d")} AS date, SUM(${SECONDS}) AS seconds, COUNT(*) AS plays
        FROM activity_history h WHERE ${where}
        GROUP BY date ORDER BY seconds DESC, date LIMIT 1
    `).get(...args) as WrappedBusiestDay | undefined) ?? null;

/** Watch seconds per month, index 0 = January. */
export const getMonthlySeconds = ({ where, args }: WrappedWhere): number[] => {
    const rows = db.prepare(`
        SELECT CAST(${LOCAL("%m")} AS INTEGER) AS month, SUM(${SECONDS}) AS seconds
        FROM activity_history h WHERE ${where} GROUP BY month
    `).all(...args) as { month: number; seconds: number }[];
    const months = Array.from({ length: MONTHS_PER_YEAR }, () => 0);
    for (const r of rows) months[r.month - 1] = r.seconds;
    return months;
};

/** Qualified plays started per local hour, index 0 = 00:00. */
export const getHourlyPlays = ({ where, args }: WrappedWhere): number[] => {
    const rows = db.prepare(`
        SELECT CAST(${LOCAL("%H")} AS INTEGER) AS hour, COUNT(*) AS plays
        FROM activity_history h WHERE ${where} AND ${QUALIFIED} GROUP BY hour
    `).all(...args) as { hour: number; plays: number }[];
    const hours = Array.from({ length: HOURS_PER_DAY }, () => 0);
    for (const r of rows) hours[r.hour] = r.plays;
    return hours;
};

export const getDevices = ({ where, args }: WrappedWhere): WrappedDevice[] =>
    db.prepare(`
        SELECT COALESCE(NULLIF(TRIM(h.platform), ''), 'Unknown') AS name, COUNT(*) AS plays, SUM(${SECONDS}) AS seconds
        FROM activity_history h WHERE ${where}
        GROUP BY name ORDER BY seconds DESC LIMIT ?
    `).all(...args, TOP_DEVICES) as WrappedDevice[];

/** Index of the largest value (first wins ties); -1 when every value is 0. */
export const peakIndex = (values: number[]): number => {
    const best = values.reduce((b, v, i) => (v > values[b] ? i : b), 0);
    return values[best] > 0 ? best : -1;
};
