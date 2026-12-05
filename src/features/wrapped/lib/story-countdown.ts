/** Pure helpers for the story's countdown lists and display type. */

export const COUNTDOWN_MAX = 5;

export type Ranked<T> = T & { rank: number };

/**
 * A top list told backwards: `rows` run from the lowest rank up to #2 (the
 * order they appear on screen), `top` is #1 for the full-slide reveal.
 */
export const countdownOrder = <T>(items: readonly T[], max = COUNTDOWN_MAX): { rows: Ranked<T>[]; top: Ranked<T> | null } => {
    const ranked = items.slice(0, max).map((item, i) => ({ ...item, rank: i + 1 }));
    const [top = null, ...rest] = ranked;
    return { rows: rest.reverse(), top };
};

/**
 * Display sizes in container-query width units, so a phone and the centred
 * desktop stage scale the same type. Longer strings step down a size.
 */
export const DISPLAY_SIZE = {
    mega: "text-[60cqw]",
    hero: "text-[40cqw]",
    xl: "text-[30cqw]",
    lg: "text-[22cqw]",
    md: "text-[16cqw]",
    sm: "text-[12cqw]",
    xs: "text-[9cqw]",
} as const;

export type DisplaySize = keyof typeof DISPLAY_SIZE;

/** Black-weight glyphs run ~0.55em wide, so each step keeps its longest word under ~90% of the stage. */
const SIZE_STEPS: { maxChars: number; size: DisplaySize }[] = [
    { maxChars: 5, size: "xl" },
    { maxChars: 7, size: "lg" },
    { maxChars: 10, size: "md" },
    { maxChars: 14, size: "sm" },
];

/** Numbers are all digits (narrower than letters), so a two-digit count can fill the stage. */
export const numberSizeFor = (formatted: string): DisplaySize =>
    formatted.length <= 2 ? "mega" : formatted.length <= 3 ? "hero" : formatted.length <= 5 ? "xl" : "lg";

/** Big enough to own the slide, small enough that the longest word still fits the width. */
export const displaySizeFor = (text: string): DisplaySize => {
    const longestWord = Math.max(0, ...text.split(/\s+/).map((w) => w.length));
    const measure = Math.max(longestWord, Math.ceil(text.length / 3));
    return SIZE_STEPS.find((s) => measure <= s.maxChars)?.size ?? "xs";
};
