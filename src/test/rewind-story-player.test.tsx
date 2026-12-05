import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { StoryPlayer } from "@/features/wrapped/components/player/StoryPlayer";
import { TopTitlesCard } from "@/features/wrapped/components/cards/TitleCards";
import { SlideContext } from "@/features/wrapped/components/story/story-context";
import { useStoryPlayer } from "@/features/wrapped/hooks/useStoryPlayer";
import { DEFAULT_SLIDE_MS, HOLD_DELAY_MS, TEASER_MS } from "@/features/wrapped/lib/story-timing";
import type { WrappedData } from "@/lib/stats/wrapped";

const title = (mediaId: number, name: string) => ({ mediaId, title: name, year: 2020, plays: 3, seconds: 7200, thumb: null });

const data: WrappedData = {
    userId: "u1",
    userName: "Alice",
    year: 2026,
    totals: { plays: 42, seconds: 3600 * 120, activeDays: 30, titles: 12 },
    topMovies: [title(1, "Dune"), title(2, "Heat")],
    topShows: [title(10, "Severance")],
    longestBinge: null,
    busiestDay: null,
    busiestMonth: { month: 3, seconds: 90_000 },
    favouriteHour: null,
    monthlySeconds: Array(12).fill(0),
    hourlyPlays: Array(24).fill(0),
    devices: [],
    genres: null,
    rank: null,
    longestStreak: null,
    weekday: { plays: Array(7).fill(0), seconds: Array(7).fill(0) },
    firstPlay: null,
    yoy: null,
    onlyYou: [],
    favouriteDecade: null,
    discoveries: { count: 0, titles: [] },
    personality: null,
    cast: null,
};

const announced = () => screen.getByText(/^Card \d+ of \d+:/).textContent;
const stage = () => screen.getByTestId("story-stage");
const tap = () => {
    fireEvent.pointerDown(stage());
    fireEvent.pointerUp(stage());
};
const key = (k: string) => fireEvent.keyDown(window, { key: k });
const yearHeading = () => screen.queryByRole("heading", { name: "2026" });

const stubReducedMotion = (matches: boolean) =>
    vi.stubGlobal("matchMedia", (query: string) => ({ matches, media: query, addEventListener() {}, removeEventListener() {} }));

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("StoryPlayer", () => {
    it("is a labelled modal dialog with focus inside, and hands focus back on close", () => {
        const opener = document.createElement("button");
        document.body.appendChild(opener);
        opener.focus();
        const { unmount } = render(<StoryPlayer data={data} onClose={() => {}} />);
        const dialog = screen.getByRole("dialog", { name: "Alice's 2026 Rewind" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(dialog).toHaveFocus();
        unmount();
        expect(opener).toHaveFocus();
        opener.remove();
    });

    it("reveals on the first tap and advances on the second", () => {
        render(<StoryPlayer data={data} onClose={() => {}} />);
        expect(announced()).toBe("Card 1 of 5: Your year");
        expect(yearHeading()).not.toBeInTheDocument();
        tap();
        expect(yearHeading()).toBeInTheDocument();
        expect(announced()).toBe("Card 1 of 5: Your year");
        tap();
        expect(announced()).toBe("Card 2 of 5: Time well spent");
    });

    it("drives with the keyboard: → reveals then advances, ← goes back revealed, Esc closes", () => {
        const onClose = vi.fn();
        render(<StoryPlayer data={data} onClose={onClose} />);
        key("ArrowRight");
        key("ArrowRight");
        expect(announced()).toBe("Card 2 of 5: Time well spent");
        key("ArrowLeft");
        expect(announced()).toBe("Card 1 of 5: Your year");
        expect(yearHeading()).toBeInTheDocument();
        key("Escape");
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("uses the side buttons and the Close button", () => {
        const onClose = vi.fn();
        render(<StoryPlayer data={data} onClose={onClose} />);
        fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
        fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
        expect(announced()).toBe("Card 2 of 5: Time well spent");
        fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
        expect(announced()).toBe("Card 1 of 5: Your year");
        fireEvent.click(screen.getByRole("button", { name: "Close story" }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("auto-advances after the slide's duration, and stops while paused or held", () => {
        vi.useFakeTimers();
        render(<StoryPlayer data={data} onClose={() => {}} />);
        act(() => void vi.advanceTimersByTime(TEASER_MS));
        expect(yearHeading()).toBeInTheDocument();
        act(() => void vi.advanceTimersByTime(DEFAULT_SLIDE_MS - TEASER_MS));
        expect(announced()).toBe("Card 2 of 5: Time well spent");

        fireEvent.click(screen.getByRole("button", { name: "Pause story" }));
        act(() => void vi.advanceTimersByTime(DEFAULT_SLIDE_MS * 3));
        expect(announced()).toBe("Card 2 of 5: Time well spent");
        fireEvent.click(screen.getByRole("button", { name: "Play story" }));

        // Press and hold: pauses, and releasing does not count as a tap.
        fireEvent.pointerDown(stage());
        act(() => void vi.advanceTimersByTime(HOLD_DELAY_MS));
        act(() => void vi.advanceTimersByTime(DEFAULT_SLIDE_MS * 2));
        fireEvent.pointerUp(stage());
        expect(announced()).toBe("Card 2 of 5: Time well spent");
    });

    it("space toggles pause", () => {
        render(<StoryPlayer data={data} onClose={() => {}} />);
        key(" ");
        expect(screen.getByRole("button", { name: "Play story" })).toBeInTheDocument();
    });

    it("reduced motion: payoff shown at once, no auto-advance, no pause control", () => {
        stubReducedMotion(true);
        vi.useFakeTimers();
        render(<StoryPlayer data={data} onClose={() => {}} />);
        expect(yearHeading()).toBeInTheDocument();
        act(() => void vi.advanceTimersByTime(DEFAULT_SLIDE_MS * 5));
        expect(announced()).toBe("Card 1 of 5: Your year");
        expect(screen.queryByRole("button", { name: "Pause story" })).not.toBeInTheDocument();
        tap();
        expect(announced()).toBe("Card 2 of 5: Time well spent");
    });

    it("ignores taps on controls inside a slide", () => {
        stubReducedMotion(true);
        render(<StoryPlayer data={data} onClose={() => {}} />);
        for (let i = 0; i < 4; i++) key("ArrowRight");
        expect(announced()).toBe("Card 5 of 5: Summary");
        const copy = screen.getByRole("button", { name: "Copy link" });
        fireEvent.pointerDown(copy);
        fireEvent.pointerUp(copy);
        expect(announced()).toBe("Card 5 of 5: Summary");
        fireEvent.click(screen.getByRole("button", { name: "Watch again" }));
        expect(announced()).toBe("Card 1 of 5: Your year");
    });
});

describe("useStoryPlayer holds", () => {
    it("stops the clock while an in-slide dialog holds the story", () => {
        const schedule = { beats: [TEASER_MS], duration: DEFAULT_SLIDE_MS, autoAdvance: true };
        const { result } = renderHook(() => useStoryPlayer({ count: 3, scheduleAt: () => schedule, reducedMotion: false }));
        expect(result.current.running).toBe(true);
        act(() => result.current.setHold("consent", true));
        expect(result.current).toMatchObject({ running: false, blocked: true });
        act(() => result.current.setHold("consent", false));
        expect(result.current.running).toBe(true);
    });
});

describe("CountdownList", () => {
    const titles = [1, 2, 3, 4, 5].map((n) => title(n, `Show ${n}`));
    const at = (beat: number) => (
        <SlideContext.Provider value={{ beat, active: true, animate: false, field: "velvet" }}>
            <TopTitlesCard noun="show" titles={titles} />
        </SlideContext.Provider>
    );

    it("counts #5 down to #2, then gives #1 the slide", () => {
        const { rerender } = render(at(1));
        const rows = screen.getAllByRole("listitem").map((li) => li.textContent);
        expect(rows.map((r) => r?.match(/^\d/)?.[0])).toEqual(["5", "4", "3", "2"]);
        expect(screen.queryByRole("heading", { name: "Show 1" })).not.toBeInTheDocument();
        rerender(at(2));
        expect(screen.getByRole("heading", { name: "Show 1" })).toBeInTheDocument();
        expect(screen.getByText("Your number one show")).toBeInTheDocument();
    });
});
