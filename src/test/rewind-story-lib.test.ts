import { describe, expect, it } from "vitest";
import { STORY_ORDER, type StoryCardKey } from "@/features/wrapped/lib/story-cards";
import { STORY_FIELDS, assignFields, type FieldName } from "@/features/wrapped/lib/story-fields";
import { AA_BODY, contrastRatio } from "@/features/wrapped/lib/story-contrast";
import { countdownOrder, displaySizeFor } from "@/features/wrapped/lib/story-countdown";
import { COUNTDOWN_HOLD_MS, COUNTDOWN_STEP_MS, DEFAULT_SLIDE_MS, MIN_PAYOFF_MS, TEASER_MS, countdownBeats, slideDuration } from "@/features/wrapped/lib/story-timing";
import { bingeTeaser, countdownTeaser } from "@/features/wrapped/lib/story-copy";
import { wrappedHoursCount } from "@/features/wrapped/lib/wrapped-format";

const noAdjacentRepeat = (fields: FieldName[]) => fields.every((f, i) => i === 0 || f !== fields[i - 1]);

/** Deterministic PRNG so the subset sweep is reproducible. */
const mulberry32 = (seed: number) => () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("assignFields", () => {
    it("gives the full story its spec colours", () => {
        const fields = assignFields(STORY_ORDER);
        const at = (key: StoryCardKey) => fields[STORY_ORDER.indexOf(key)];
        expect(at("intro")).toBe("lateshow");
        expect(at("time")).toBe("marquee");
        expect(at("shows")).toBe("velvet");
        expect(at("movies")).toBe("usher");
        expect(at("people")).toBe("ticket");
        expect(at("binge")).toBe("lateshow");
        expect(at("streak")).toBe("marquee");
        expect(at("weekday")).toBe("usher");
        expect(at("taste")).toBe("ticket");
        expect(at("personality")).toBe("marquee");
        expect(at("outro")).toBe("lateshow");
        expect(noAdjacentRepeat(fields)).toBe(true);
    });

    it("never repeats a colour on neighbouring slides, whatever cards are skipped", () => {
        const random = mulberry32(42);
        for (let run = 0; run < 2000; run++) {
            const subset = STORY_ORDER.filter(() => random() < 0.6);
            expect(noAdjacentRepeat(assignFields(subset))).toBe(true);
        }
        for (const skipped of STORY_ORDER) {
            expect(noAdjacentRepeat(assignFields(STORY_ORDER.filter((k) => k !== skipped)))).toBe(true);
        }
    });
});

describe("field contrast", () => {
    it("passes WCAG AA for body and secondary text on every field", () => {
        for (const field of Object.values(STORY_FIELDS)) {
            expect(contrastRatio(field.fg, field.bg)).toBeGreaterThanOrEqual(AA_BODY);
            expect(contrastRatio(field.fg, field.bg, field.mutedAlpha)).toBeGreaterThanOrEqual(AA_BODY);
        }
    });

    it("computes known ratios", () => {
        expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
        expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    });
});

describe("countdownOrder", () => {
    const items = [1, 2, 3, 4, 5, 6].map((n) => ({ key: n, title: `T${n}` }));

    it("counts #5 down to #2, then #1 on its own", () => {
        const { rows, top } = countdownOrder(items);
        expect(rows.map((r) => r.rank)).toEqual([5, 4, 3, 2]);
        expect(rows.map((r) => r.title)).toEqual(["T5", "T4", "T3", "T2"]);
        expect(top).toMatchObject({ rank: 1, title: "T1" });
    });

    it("handles short and empty lists", () => {
        expect(countdownOrder(items.slice(0, 1))).toEqual({ rows: [], top: { key: 1, title: "T1", rank: 1 } });
        expect(countdownOrder([])).toEqual({ rows: [], top: null });
    });
});

describe("story timing and copy", () => {
    it("schedules countdown beats and stretches short slides", () => {
        expect(countdownBeats(1)).toEqual([TEASER_MS]);
        expect(countdownBeats(5)).toEqual([TEASER_MS, TEASER_MS + 4 * COUNTDOWN_STEP_MS + COUNTDOWN_HOLD_MS]);
        expect(slideDuration([TEASER_MS])).toBe(DEFAULT_SLIDE_MS);
        expect(slideDuration([9000])).toBe(9000 + MIN_PAYOFF_MS);
    });

    it("words teasers in plain second person", () => {
        expect(bingeTeaser(new Date(2026, 2, 14, 20).getTime())).toBe("Then there was that one weekend…");
        expect(bingeTeaser(new Date(2026, 2, 17, 20).getTime())).toBe("Then there was that one Tuesday…");
        expect(countdownTeaser(5, "show")).toBe("Your top 5 shows, counting down.");
        expect(countdownTeaser(1, "movie")).toBe("One movie stood above the rest.");
    });

    it("sizes display text by length and counts hours as numbers", () => {
        expect(displaySizeFor("2026")).toBe("xl");
        expect(displaySizeFor("Severance")).toBe("md");
        expect(displaySizeFor("The Binge Machine")).toBe("lg");
        expect(displaySizeFor("The Completionist")).toBe("sm");
        expect(displaySizeFor("Supercalifragilistic")).toBe("xs");
        expect(wrappedHoursCount(3600 * 1204)).toEqual({ value: 1204, unit: "hours" });
        expect(wrappedHoursCount(1800)).toEqual({ value: 30, unit: "minutes" });
    });
});
