import type { SummaryModel, SummaryTitle } from "./summary-model";

/**
 * Pure layout of the 9:16 share image: SummaryModel → draw operations in
 * canvas pixels. No DOM, so it is unit-testable; share-image-render.ts paints
 * the ops (and does the text measuring that fitText needs).
 */

export const SHARE_IMAGE = { width: 1080, height: 1920 } as const;

export const SHARE_FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const COLORS = {
    background: "#05070f",
    amber: "#fcd34d",
    white: "#ffffff",
    muted: "rgba(255,255,255,0.55)",
    panel: "rgba(255,255,255,0.06)",
    placeholder: "rgba(255,255,255,0.08)",
    glowAmber: "rgba(251,191,36,0.20)",
    glowViolet: "rgba(168,85,247,0.22)",
    glowBlue: "rgba(59,130,246,0.14)",
} as const;

const PAD = 96;
const CONTENT_W = SHARE_IMAGE.width - PAD * 2;
const CENTER_X = SHARE_IMAGE.width / 2;
const POSTER = { y: 760, w: 405, h: 608, radius: 24 } as const;
const POSTER_GAP = CONTENT_W - POSTER.w * 2;
const PANEL = { y: 1690, h: 150, gap: 24, radius: 28 } as const;
const PANEL_W = (CONTENT_W - PANEL.gap) / 2;
const PANEL_TEXT_INSET = 36;

export type TextOp = {
    kind: "text";
    text: string;
    x: number;
    y: number;
    size: number;
    weight: number;
    color: string;
    align: "left" | "center";
    maxWidth: number;
};
export type DrawOp =
    | { kind: "fill"; color: string }
    | { kind: "glow"; x: number; y: number; radius: number; color: string }
    | { kind: "panel"; x: number; y: number; w: number; h: number; radius: number; color: string }
    | { kind: "poster"; src: string | null; x: number; y: number; w: number; h: number; radius: number; placeholder: string }
    | TextOp;

const text = (value: string, x: number, y: number, size: number, weight: number, color: string, align: TextOp["align"], maxWidth: number): TextOp =>
    ({ kind: "text", text: value, x, y, size, weight, color, align, maxWidth });

const titleColumn = (label: string, item: SummaryTitle | null, x: number): DrawOp[] => [
    { kind: "poster", src: item?.poster ?? null, x, y: POSTER.y, w: POSTER.w, h: POSTER.h, radius: POSTER.radius, placeholder: COLORS.placeholder },
    text(label.toUpperCase(), x, POSTER.y + POSTER.h + 64, 28, 600, COLORS.muted, "left", POSTER.w),
    text(item?.title ?? "—", x, POSTER.y + POSTER.h + 116, 40, 700, COLORS.white, "left", POSTER.w),
];

const statPanel = (label: string, value: string, x: number): DrawOp[] => [
    { kind: "panel", x, y: PANEL.y, w: PANEL_W, h: PANEL.h, radius: PANEL.radius, color: COLORS.panel },
    text(label.toUpperCase(), x + PANEL_TEXT_INSET, PANEL.y + 56, 26, 600, COLORS.muted, "left", PANEL_W - PANEL_TEXT_INSET * 2),
    text(value, x + PANEL_TEXT_INSET, PANEL.y + 112, 40, 700, COLORS.white, "left", PANEL_W - PANEL_TEXT_INSET * 2),
];

export const streakLabel = (days: number | null): string => (days && days > 1 ? `${days} days` : "—");

export function layoutShareImage(m: SummaryModel): DrawOp[] {
    return [
        { kind: "fill", color: COLORS.background },
        { kind: "glow", x: 0, y: 0, radius: 900, color: COLORS.glowAmber },
        { kind: "glow", x: SHARE_IMAGE.width, y: 300, radius: 900, color: COLORS.glowViolet },
        { kind: "glow", x: CENTER_X, y: SHARE_IMAGE.height, radius: 900, color: COLORS.glowBlue },
        text(`PLEXMO REWIND ${m.year}`, PAD, 200, 36, 700, COLORS.amber, "left", CONTENT_W),
        text(`${m.userName}'s year`, PAD, 300, 72, 800, COLORS.white, "left", CONTENT_W),
        text(m.hours.value, PAD, 540, 220, 800, COLORS.amber, "left", CONTENT_W),
        text(`${m.hours.unit} watched · ${m.plays.toLocaleString("en-US")} plays`, PAD, 630, 44, 500, COLORS.muted, "left", CONTENT_W),
        ...titleColumn("Top show", m.topShow, PAD),
        ...titleColumn("Top movie", m.topMovie, PAD + POSTER.w + POSTER_GAP),
        ...(m.personality ? [text(m.personality, PAD, 1630, 52, 800, COLORS.amber, "left", CONTENT_W)] : []),
        ...statPanel("Top genre", m.topGenre ?? "—", PAD),
        ...statPanel("Longest streak", streakLabel(m.streakDays), PAD + PANEL_W + PANEL.gap),
        text("Made with Plexmo", CENTER_X, 1880, 28, 500, COLORS.muted, "center", CONTENT_W),
    ];
}

const ELLIPSIS = "…";

/** Longest prefix of `value` (plus an ellipsis) that fits `maxWidth`, per the given measure. */
export function fitText(value: string, maxWidth: number, measure: (s: string) => number): string {
    if (measure(value) <= maxWidth) return value;
    const chars = Array.from(value);
    let lo = 0;
    let hi = chars.length;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (measure(chars.slice(0, mid).join("").trimEnd() + ELLIPSIS) <= maxWidth) lo = mid;
        else hi = mid - 1;
    }
    return lo === 0 ? ELLIPSIS : chars.slice(0, lo).join("").trimEnd() + ELLIPSIS;
}
