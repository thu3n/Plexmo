/**
 * Story-mode timing. A slide's beats are the moments its reveal steps forward
 * (teaser → payoff → …); `beats` lists when each beat after the first starts,
 * in ms from the slide opening. Pure, so the schedule is unit-testable.
 */

/** How long the teaser line holds the stage before the payoff lands. */
export const TEASER_MS = 1400;
/** The personality is the climax, so its teaser lingers. */
export const CLIMAX_TEASER_MS = 2600;
export const DEFAULT_SLIDE_MS = 7000;
/** Lists and countdowns need longer to read. */
export const LIST_SLIDE_MS = 10_000;
/** Payoff stays at least this long after its last beat, whatever the slide's base duration. */
export const MIN_PAYOFF_MS = 4000;

export const COUNT_UP_MS = 1200;
/** Countdown rows (#5 → #2) land this far apart. */
export const COUNTDOWN_STEP_MS = 500;
/** Pause on the last row before #1 takes the slide. */
export const COUNTDOWN_HOLD_MS = 1200;

/** Page backdrop follows the slide colour over this long. */
export const BACKDROP_TRANSITION_MS = 400;
/** A press longer than this is a hold (pause), not a tap. */
export const HOLD_DELAY_MS = 220;
/** A downward drag past this closes the story on touch. */
export const SWIPE_CLOSE_PX = 80;

/** Default two-beat slide: teaser, then payoff. */
export const TWO_BEATS: readonly number[] = [TEASER_MS];
/** Interactive slides (summary) open fully revealed. */
export const ONE_BEAT: readonly number[] = [];

/** Teaser, the rows counting down, then #1 on its own. */
export const countdownBeats = (count: number): number[] =>
    count > 1 ? [TEASER_MS, TEASER_MS + (count - 1) * COUNTDOWN_STEP_MS + COUNTDOWN_HOLD_MS] : [TEASER_MS];

/** Total time on a slide: its base duration, stretched so the last beat always gets MIN_PAYOFF_MS. */
export const slideDuration = (beats: readonly number[], base = DEFAULT_SLIDE_MS): number =>
    Math.max(base, (beats[beats.length - 1] ?? 0) + MIN_PAYOFF_MS);
