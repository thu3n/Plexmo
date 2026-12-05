import { WEEKDAY_NAMES } from "./rewind-format";

/** Pure copy helpers for story teasers: sentence case, second person, short. */

const SUNDAY = 0;
const SATURDAY = 6;

/** "Then there was that one weekend…" — or the weekday it really was. */
export const bingeTeaser = (startedAt: number): string => {
    const day = new Date(startedAt).getDay();
    const when = day === SUNDAY || day === SATURDAY ? "weekend" : WEEKDAY_NAMES[day];
    return `Then there was that one ${when}…`;
};

/** "Your top 5 shows, counting down." / "One movie stood above the rest." */
export const countdownTeaser = (count: number, noun: "show" | "movie"): string =>
    count > 1 ? `Your top ${count} ${noun}s, counting down.` : `One ${noun} stood above the rest.`;

export const playsLabel = (n: number): string => `${n.toLocaleString("en-US")} ${n === 1 ? "play" : "plays"}`;
