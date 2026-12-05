import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import type { ReactNode } from "react";
import { StoryPlayer } from "@/features/wrapped/components/player/StoryPlayer";
import { SlideContext } from "@/features/wrapped/components/story/story-context";
import { WrappedControls } from "@/features/wrapped/components/WrappedControls";
import { PersonalityCard } from "@/features/wrapped/components/cards/PersonalityCard";
import { BingeExplainer } from "@/components/BingeExplainer";
import { RewindSettingsPanel } from "@/features/settings/components/rewind/RewindSettingsPanel";
import { LanguageProvider } from "@/components/LanguageContext";
import { FeedbackProvider } from "@/components/ui/Feedback";
import { BINGE_DEFINITION } from "@/lib/binge-copy";
import type { WrappedData } from "@/lib/stats/wrapped";
import type { WrappedPersonality } from "@/lib/stats/wrapped-personality";

// Reduced motion: every slide fully revealed, one key press per slide.
const stubReducedMotion = () =>
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }));

/** Walks the whole story, collecting what each step put on the page. */
const walkStory = (slides: number): string => {
    const seen: string[] = [];
    for (let i = 0; i < slides; i++) {
        seen.push(document.body.textContent ?? "");
        fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    return seen.join("\n");
};

afterEach(() => {
    vi.unstubAllGlobals();
});

const title = (mediaId: number) => ({ mediaId, title: `Title ${mediaId}`, year: 1994, plays: 2, seconds: 3600, thumb: null });

const data: WrappedData = {
    userId: "u1",
    userName: "Alice",
    year: 2026,
    totals: { plays: 40, seconds: 360_000, activeDays: 20, titles: 12 },
    topMovies: [title(1)],
    topShows: [title(2)],
    longestBinge: { showMediaId: 2, showTitle: "Title 2", episodes: 4, seconds: 9000, startedAt: 0, endedAt: 1, thumb: null },
    busiestDay: { date: "2026-03-14", seconds: 18_000, plays: 6 },
    busiestMonth: { month: 3, seconds: 90_000 },
    favouriteHour: { hour: 21, plays: 10 },
    monthlySeconds: Array(12).fill(1),
    hourlyPlays: Array(24).fill(1),
    devices: [{ name: "Apple TV", plays: 20, seconds: 300_000 }],
    genres: [{ genre: "Drama", plays: 12 }],
    rank: { position: 1, of: 5 },
    longestStreak: { days: 9, start: "2026-02-01", end: "2026-02-09" },
    weekday: { plays: [1, 2, 3, 4, 5, 6, 7], seconds: [1, 2, 3, 4, 5, 6, 7] },
    firstPlay: { title: "Title 9", startTime: 0, thumb: null, mediaId: 9 },
    yoy: { prevSeconds: 100_000, prevPlays: 20, deltaPct: 20, basis: "full" },
    onlyYou: [title(3)],
    favouriteDecade: { decade: 1990, share: 0.4, titles: [title(4)] },
    discoveries: { count: 3, titles: [title(5)] },
    personality: { id: "night_owl", strength: 0.8, secondary: null, evidence: [] },
    cast: { directors: [{ name: "Jane Doe", titles: 2, seconds: 7200, thumb: null }], actors: [] },
};

describe("StoryPlayer (Rewind v2)", () => {
    it("keeps thin segments above 12 cards (no counter) and announces the current card", () => {
        stubReducedMotion();
        render(<StoryPlayer data={data} serverSummary={{ seconds: 1e6, plays: 400, activeUsers: 6, topTitle: null, userSharePct: 12.5 }} onClose={() => {}} />);
        const segments = document.querySelectorAll("[data-story-segment]");
        expect(segments).toHaveLength(19);
        expect(segments[0]).toHaveClass("h-[2px]");
        expect(screen.queryByText("1 / 19")).not.toBeInTheDocument();
        expect(screen.getByText("Card 1 of 19: Your year")).toBeInTheDocument();
        const story = walkStory(19);
        expect(story).toContain("+20% vs 2025");
        expect(story).toContain("JD");
        expect(story).toContain(BINGE_DEFINITION);
        expect(story).toContain("You lived in the");
    });

    it("gives an empty year an encouraging outro", () => {
        stubReducedMotion();
        render(<StoryPlayer data={{ ...data, totals: { plays: 0, seconds: 0, activeDays: 0, titles: 0 } }} onClose={() => {}} />);
        expect(document.querySelectorAll("[data-story-segment]")).toHaveLength(2);
        fireEvent.keyDown(window, { key: "ArrowRight" });
        expect(screen.getByText("Your 2026 story is still unwritten.")).toBeInTheDocument();
    });
});

describe("PersonalityCard", () => {
    const personality: WrappedPersonality = { id: "binge_machine", strength: 1, secondary: "night_owl", evidence: [] };
    const at = (beat: number) => (
        <SlideContext.Provider value={{ beat, active: true, animate: false, field: "marquee" }}>
            <PersonalityCard personality={personality} />
        </SlideContext.Provider>
    );

    it("holds the archetype back during the teaser, then reveals it", () => {
        const { rerender } = render(at(0));
        expect(screen.queryByRole("heading", { name: "The Binge Machine" })).not.toBeInTheDocument();
        rerender(at(1));
        expect(screen.getByRole("heading", { name: "The Binge Machine" })).toBeInTheDocument();
        expect(screen.getByText("The Night Owl")).toBeInTheDocument();
        expect(screen.getByText(BINGE_DEFINITION)).toBeInTheDocument();
    });
});

describe("BingeExplainer", () => {
    it("toggles the definition with aria-expanded", () => {
        render(<BingeExplainer />);
        const button = screen.getByRole("button", { name: "What counts as a binge?" });
        expect(button).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(button);
        expect(button).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByText(BINGE_DEFINITION)).toBeVisible();
    });
});

describe("WrappedControls server picker", () => {
    const servers = [{ id: "a", name: "Home" }, { id: "b", name: "Cabin" }];
    const base = { year: 2026, years: [2026], userId: "u1", people: null };

    it("is hidden in combined scope and with a single server", () => {
        const { rerender } = render(<WrappedControls {...base} scope={{ mode: "combined", serverId: null, servers }} onSelect={() => {}} />);
        expect(screen.queryByLabelText("Server")).not.toBeInTheDocument();
        rerender(<WrappedControls {...base} scope={{ mode: "per_server", serverId: "a", servers: servers.slice(0, 1) }} onSelect={() => {}} />);
        expect(screen.queryByLabelText("Server")).not.toBeInTheDocument();
    });

    it("selects a server in per-server scope", () => {
        const onSelect = vi.fn();
        render(<WrappedControls {...base} scope={{ mode: "per_server", serverId: "a", servers }} onSelect={onSelect} />);
        fireEvent.change(screen.getByLabelText("Server"), { target: { value: "b" } });
        expect(onSelect).toHaveBeenCalledWith({ server: "b" });
    });
});

const wrap = (ui: ReactNode) => (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <LanguageProvider>
            <FeedbackProvider>{ui}</FeedbackProvider>
        </LanguageProvider>
    </SWRConfig>
);

const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("RewindSettingsPanel", () => {
    const servers = (n: number) => ({ servers: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `S${i}`, archived: false, hasToken: true })) });

    it("renders the switches and PUTs a change", async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (url.endsWith("/api/servers")) return jsonResponse(servers(2));
            if (init?.method === "PUT") return jsonResponse({ scopeMode: "combined", tasteEnabled: true, sharingEnabled: true });
            return jsonResponse({ scopeMode: "combined", tasteEnabled: true, sharingEnabled: false });
        });
        vi.stubGlobal("fetch", fetchMock);
        render(wrap(<RewindSettingsPanel />));

        const sharing = await screen.findByRole("switch", { name: "Share links" });
        expect(sharing).toHaveAttribute("aria-checked", "false");
        expect(await screen.findByRole("radiogroup", { name: "Server scope" })).toBeInTheDocument();
        expect(screen.getByRole("switch", { name: "Taste match" })).toHaveAttribute("aria-checked", "true");

        fireEvent.click(sharing);
        await waitFor(() => expect(screen.getByRole("switch", { name: "Share links" })).toHaveAttribute("aria-checked", "true"));
        const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
        expect(put?.[0]).toBe("/api/settings/wrapped");
        expect(JSON.parse(String(put?.[1]?.body))).toEqual({ sharingEnabled: true });
    });

    it("hides the scope choice on a single-server install", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) =>
            url.endsWith("/api/servers") ? jsonResponse(servers(1)) : jsonResponse({ scopeMode: "combined", tasteEnabled: true, sharingEnabled: false }),
        ));
        render(wrap(<RewindSettingsPanel />));
        await screen.findByRole("switch", { name: "Taste match" });
        await waitFor(() => expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument());
    });

    it("tells non-owners the page is owner-only", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "Forbidden" }, 403)));
        render(wrap(<RewindSettingsPanel />));
        expect(await screen.findByText("Only the server owner can change Rewind settings.")).toBeInTheDocument();
    });
});
