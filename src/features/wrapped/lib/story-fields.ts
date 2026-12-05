import type { StoryCardKey } from "./story-cards";

/**
 * Flat slide fields for story mode. Identity comes from cinema and the
 * viewer's poster art, so every slide is one saturated colour, never a
 * gradient. Pure so the "no two neighbours share a colour" rule is testable.
 */

export type FieldName = "marquee" | "velvet" | "lateshow" | "usher" | "ticket";

export type FieldTone = "light" | "dark";

export type StoryField = {
    bg: string;
    fg: string;
    /** Opacity of secondary text. Usher sits so close to the AA line that only full-strength text passes. */
    mutedAlpha: number;
    /** Light fields carry dark text; posters multiply into them. Dark fields screen posters in. */
    tone: FieldTone;
};

const LIGHT_TEXT = "#FFF2D9";
const DARK_TEXT = "#000000";
const MUTED_ALPHA = 0.7;

export const STORY_FIELDS: Record<FieldName, StoryField> = {
    marquee: { bg: "#F5A524", fg: DARK_TEXT, mutedAlpha: MUTED_ALPHA, tone: "light" },
    velvet: { bg: "#7A1435", fg: LIGHT_TEXT, mutedAlpha: MUTED_ALPHA, tone: "dark" },
    lateshow: { bg: "#1B1F5E", fg: LIGHT_TEXT, mutedAlpha: MUTED_ALPHA, tone: "dark" },
    usher: { bg: "#0E7C6B", fg: LIGHT_TEXT, mutedAlpha: 1, tone: "dark" },
    ticket: { bg: "#FF5FA2", fg: DARK_TEXT, mutedAlpha: MUTED_ALPHA, tone: "light" },
};

/** Fallback order when every preferred field is taken by a neighbour. */
const FIELD_ORDER: FieldName[] = ["lateshow", "marquee", "velvet", "usher", "ticket"];

/** Each card's colours, most wanted first (design spec, per-card direction). */
const PREFERENCE: Record<StoryCardKey, FieldName[]> = {
    intro: ["lateshow"],
    time: ["marquee"],
    shows: ["velvet"],
    movies: ["usher"],
    people: ["ticket"],
    binge: ["lateshow"],
    streak: ["marquee"],
    weekday: ["usher"],
    rhythm: ["usher", "lateshow"],
    decade: ["velvet"],
    discoveries: ["ticket", "usher"],
    firstPlay: ["marquee", "lateshow"],
    onlyYou: ["velvet", "ticket"],
    yoy: ["usher", "marquee"],
    devices: ["lateshow", "ticket"],
    genres: ["ticket", "velvet"],
    serverYear: ["usher", "lateshow"],
    taste: ["ticket"],
    personality: ["marquee"],
    outro: ["lateshow"],
};

const candidates = (key: StoryCardKey): FieldName[] => [...PREFERENCE[key], ...FIELD_ORDER.filter((f) => !PREFERENCE[key].includes(f))];

/**
 * One field per card, in order. Greedy: the first candidate that differs from
 * the previous slide, preferring one that also leaves the next card its
 * favourite colour.
 */
export const assignFields = (cards: readonly StoryCardKey[]): FieldName[] => {
    const out: FieldName[] = [];
    cards.forEach((key, i) => {
        const prev = out[i - 1];
        const nextWants = cards[i + 1] ? PREFERENCE[cards[i + 1]][0] : undefined;
        const options = candidates(key).filter((f) => f !== prev);
        out.push(options.find((f) => f !== nextWants || PREFERENCE[key][0] === f) ?? options[0]);
    });
    return out;
};

/** CSS custom properties a slide (and the player chrome) paints with. */
export const fieldStyle = (name: FieldName): Record<string, string> => {
    const field = STORY_FIELDS[name];
    return {
        "--story-bg": field.bg,
        "--story-fg": field.fg,
        "--story-muted": `color-mix(in srgb, ${field.fg} ${Math.round(field.mutedAlpha * 100)}%, ${field.bg})`,
    };
};
