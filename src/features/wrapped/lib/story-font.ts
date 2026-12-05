import { Big_Shoulders } from "next/font/google";

/**
 * Story-mode display face. Condensed and variable, so giant numbers fit a
 * phone width and their weight can climb during a count-up. Exposed only as
 * a CSS variable on the Rewind page and player (--font-story-display), never
 * on the app shell.
 */
export const storyDisplayFont = Big_Shoulders({
    subsets: ["latin"],
    variable: "--font-story-display",
    weight: "variable",
    display: "swap",
});
