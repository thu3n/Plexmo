import { describe, expect, it } from "vitest";
import { SHARE_IMAGE, fitText, layoutShareImage, streakLabel, type DrawOp, type TextOp } from "@/features/wrapped/lib/share-image-layout";
import { shareImageUrl, summaryFromShare, type SummaryModel } from "@/features/wrapped/lib/summary-model";
import { expiryLabel, fullShareUrl, shareErrorMessage } from "@/features/wrapped/lib/share-links";
import { shareImageFileName } from "@/features/wrapped/hooks/useShareImage";
import type { PublicSharePayload } from "@/lib/stats/wrapped-share-payload";

const model: SummaryModel = {
    year: 2026,
    userName: "Alice",
    hours: { value: "1,204", unit: "hours" },
    plays: 812,
    topShow: { title: "Severance", poster: "/api/image?path=%2Fa&serverId=s&w=360&h=540" },
    topMovie: null,
    topGenre: "Drama",
    personality: "The Night Owl",
    streakDays: 9,
};

const texts = (ops: DrawOp[]) => ops.filter((op): op is TextOp => op.kind === "text").map((op) => op.text);

describe("layoutShareImage", () => {
    const ops = layoutShareImage(model);

    it("starts with a full background and keeps every op inside 1080×1920", () => {
        expect(ops[0]).toEqual({ kind: "fill", color: expect.any(String) });
        for (const op of ops) {
            if (op.kind === "text" || op.kind === "poster" || op.kind === "panel") {
                expect(op.x).toBeGreaterThanOrEqual(0);
                expect(op.y).toBeLessThanOrEqual(SHARE_IMAGE.height);
            }
            if (op.kind === "poster" || op.kind === "panel") expect(op.x + op.w).toBeLessThanOrEqual(SHARE_IMAGE.width);
        }
    });

    it("lays out year, name, hours, titles, genre, personality and streak", () => {
        expect(texts(ops)).toEqual(expect.arrayContaining([
            "PLEXMO REWIND 2026", "Alice's year", "1,204", "hours watched · 812 plays",
            "Severance", "—", "Drama", "The Night Owl", "9 days",
        ]));
    });

    it("draws a placeholder poster for a missing title and skips an absent personality", () => {
        const posters = ops.filter((op) => op.kind === "poster");
        expect(posters.map((p) => p.kind === "poster" && p.src)).toEqual([model.topShow?.poster, null]);
        expect(texts(layoutShareImage({ ...model, personality: null }))).not.toContain("The Night Owl");
    });
});

describe("fitText", () => {
    const measure = (s: string) => s.length * 10;
    it("keeps text that fits and ellipsizes text that does not", () => {
        expect(fitText("Dune", 100, measure)).toBe("Dune");
        expect(fitText("The Lord of the Rings", 100, measure)).toBe("The Lord…");
        expect(fitText("Anything", 5, measure)).toBe("…");
    });
});

describe("summary model + share helpers", () => {
    it("maps a public payload with share-image URLs by index", () => {
        const payload: PublicSharePayload = {
            version: 1,
            userName: "Alice",
            year: 2026,
            totals: { plays: 3, seconds: 7200, activeDays: 2, titles: 2 },
            topShows: [{ title: "Severance", year: 2022, image: 0 }],
            topMovies: [{ title: "Heat", year: 1995, image: null }],
            topGenre: "Drama",
            personality: "night_owl",
            longestStreakDays: 1,
            binge: null,
            cast: null,
        };
        const m = summaryFromShare(payload, "tok");
        expect(m.topShow?.poster).toBe("/api/share/image?t=tok&i=0&w=360&h=540");
        expect(m.topMovie).toEqual({ title: "Heat", poster: null });
        expect(m.personality).toBe("The Night Owl");
        expect(summaryFromShare({ ...payload, personality: "toString" }, "tok").personality).toBeNull();
        expect(streakLabel(m.streakDays)).toBe("—");
        expect(shareImageUrl("a b", 2, { w: 10, h: 20 })).toBe("/api/share/image?t=a+b&i=2&w=10&h=20");
    });

    it("formats expiry, URLs, file names and API errors", () => {
        const now = 1_000_000_000;
        const day = 86_400_000;
        expect(expiryLabel({ status: "active", expiresAt: now + 5.5 * day }, now)).toBe("Expires in 6 days");
        expect(expiryLabel({ status: "active", expiresAt: now + day / 2 }, now)).toBe("Expires within a day");
        expect(expiryLabel({ status: "expired", expiresAt: now - 1 }, now)).toBe("Expired");
        expect(expiryLabel({ status: "revoked", expiresAt: now + day }, now)).toBe("Revoked");
        expect(fullShareUrl("/share/abc", "https://plexmo.example")).toBe("https://plexmo.example/share/abc");
        expect(shareImageFileName(2026)).toBe("plexmo-rewind-2026.png");
        expect(shareErrorMessage(403, "Sharing is disabled")).toMatch(/turned off/);
        expect(shareErrorMessage(429, "Too many active share links")).toMatch(/Revoke one/);
        expect(shareErrorMessage(429, "Too many requests")).toMatch(/Try again/);
        expect(shareErrorMessage(400, "year must be an integer")).toBe("year must be an integer");
    });
});
