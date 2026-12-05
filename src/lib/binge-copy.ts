import { BINGE_GAP_MS, MIN_BINGE_EPISODES } from "@/lib/stats/viewing-behaviour-constants";

/**
 * The one binge definition the UI explains, phrased from the same constants
 * the stats queries use — change a threshold and every caption follows.
 */

const MS_PER_MINUTE = 60_000;

export const BINGE_GAP_MINUTES = BINGE_GAP_MS / MS_PER_MINUTE;

export const BINGE_DEFINITION =
    `A binge is ${MIN_BINGE_EPISODES} or more episodes of the same show in a row, ` +
    `each started within ${BINGE_GAP_MINUTES} minutes of the last one ending.`;

/** Compact caption for panels with little room. */
export const BINGE_CAPTION =
    `${MIN_BINGE_EPISODES}+ episodes of one show, each starting within ${BINGE_GAP_MINUTES} min of the last one ending`;
