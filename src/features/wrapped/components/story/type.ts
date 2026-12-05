/**
 * Story type scale. Container-query units (the player stage is the
 * container), clamped so text stays readable on the smallest phone and
 * does not balloon on the desktop stage.
 */
export const TEASE = "text-[clamp(26px,8.6cqw,42px)] font-semibold leading-[1.1] tracking-tight";
export const LEAD = "text-[clamp(17px,5.4cqw,26px)] font-medium leading-tight";
export const BODY = "text-[clamp(15px,4.4cqw,21px)] leading-snug";
export const SMALL = "text-[clamp(12px,3.3cqw,15px)] leading-snug";

export const FG = "text-[color:var(--story-fg)]";
export const MUTED = "text-[color:var(--story-muted)]";

/** A thin rule / chip outline in the slide's text colour. */
export const HAIRLINE = "border-[color-mix(in_srgb,var(--story-fg)_30%,transparent)]";

/** Small outlined pill (rank, year-over-year). */
export const CHIP = "inline-flex w-fit items-center rounded-full border px-3 py-1 font-medium " + HAIRLINE;
