/** WCAG 2 contrast maths for the story field tokens (tested against AA in story-fields tests). */

const HEX_RADIX = 16;
const CHANNEL_MAX = 255;
const LINEAR_THRESHOLD = 0.03928;
const LUMA = [0.2126, 0.7152, 0.0722] as const;
const FLARE = 0.05;

const channels = (hex: string): number[] => {
    const h = hex.replace("#", "");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), HEX_RADIX));
};

const linear = (c: number): number => {
    const s = c / CHANNEL_MAX;
    return s <= LINEAR_THRESHOLD ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const luminance = (rgb: number[]): number => rgb.reduce((sum, c, i) => sum + LUMA[i] * linear(c), 0);

/** Contrast of `fg` drawn at `alpha` over `bg` (alpha-blended first, as the browser paints it). */
export const contrastRatio = (fg: string, bg: string, alpha = 1): number => {
    const b = channels(bg);
    const f = channels(fg).map((c, i) => alpha * c + (1 - alpha) * b[i]);
    const [hi, lo] = [luminance(f), luminance(b)].sort((x, y) => y - x);
    return (hi + FLARE) / (lo + FLARE);
};

/** WCAG AA for body text. */
export const AA_BODY = 4.5;
