import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import type { ReactNode } from "react";
import { TasteMatchCard } from "@/features/wrapped/components/cards/TasteMatchCard";
import { TasteConsentDialog } from "@/features/wrapped/components/consent/TasteConsentDialog";
import { TasteSharingControl } from "@/features/wrapped/components/consent/TasteSharingControl";
import { consentAudience, tasteKey, type TasteResponse } from "@/features/wrapped/lib/taste-api";

afterEach(() => {
    vi.unstubAllGlobals();
});

const wrap = (ui: ReactNode) => <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>;

const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const pseudoMatch = { label: "Velvet Projectionist", named: false, thumb: null, scorePct: 85, sharedGenres: ["Drama", "Sci-Fi"], sharedTitles: [] };
const namedMatch = { label: "Bob", named: true, thumb: "https://plex.tv/users/1/avatar", scorePct: 87, sharedGenres: ["Drama"], sharedTitles: ["Severance"] };

const taste = (over: Partial<TasteResponse>): TasteResponse => ({
    enabled: true,
    available: true,
    consent: "unset",
    matches: [pseudoMatch],
    ...over,
});

/** Serves GET taste from a mutable response; records PUT bodies. */
const stubApi = (initial: TasteResponse) => {
    let current = initial;
    const puts: unknown[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "PUT") {
            const body = JSON.parse(String(init.body)) as { visibility: TasteResponse["consent"] };
            puts.push(body);
            current = { ...current, consent: body.visibility };
            return jsonResponse({ visibility: body.visibility, updatedAt: 1 });
        }
        return jsonResponse(current);
    });
    vi.stubGlobal("fetch", fetchMock);
    return { fetchMock, puts };
};

const servers = [{ id: "a", name: "Home" }, { id: "b", name: "Cabin" }];

describe("TasteMatchCard", () => {
    it("does not fetch until the card is near", () => {
        const { fetchMock } = stubApi(taste({}));
        render(wrap(<TasteMatchCard year={2026} scope={null} near={false} />));
        expect(fetchMock).not.toHaveBeenCalled();
        expect(screen.getByText("Finding your taste twin…")).toBeInTheDocument();
    });

    it("unset: shows the pseudonymous match and the opt-in prompt", async () => {
        const { fetchMock } = stubApi(taste({}));
        render(wrap(<TasteMatchCard year={2026} scope={{ mode: "per_server", serverId: "a", servers }} near />));
        expect(await screen.findByText("Velvet Projectionist")).toBeInTheDocument();
        expect(fetchMock.mock.calls[0][0]).toBe("/api/stats/wrapped/taste?year=2026&server=a");
        expect(screen.getByText("85% match")).toBeInTheDocument();
        expect(screen.getByText("Sci-Fi")).toBeInTheDocument();
        expect(screen.queryByText("You both watched")).not.toBeInTheDocument();
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Want to see who you match with?" })).toBeInTheDocument();
        expect(screen.getByText("You'll see their name if they've also opted in.")).toBeInTheDocument();
    });

    it("pseudonymous: offers only a small Change sharing link", async () => {
        stubApi(taste({ consent: "pseudonymous" }));
        render(wrap(<TasteMatchCard year={2026} scope={null} near />));
        expect(await screen.findByRole("button", { name: "Change sharing" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Want to see who you match with?" })).not.toBeInTheDocument();
    });

    it("named: shows avatar, shared titles and the both-opted-in note", async () => {
        stubApi(taste({ consent: "named", matches: [namedMatch] }));
        const { container } = render(wrap(<TasteMatchCard year={2026} scope={null} near />));
        expect(await screen.findByText("Bob")).toBeInTheDocument();
        expect(container.querySelector("img")?.getAttribute("src")).toBe(
            `/api/image?path=${encodeURIComponent(namedMatch.thumb)}`,
        );
        expect(screen.getByText("Severance")).toBeInTheDocument();
        expect(screen.getByText("Names show only when both of you opted in.")).toBeInTheDocument();
    });

    it("pool_too_small: explains instead of matching", async () => {
        stubApi(taste({ available: false, reason: "pool_too_small", matches: [] }));
        render(wrap(<TasteMatchCard year={2026} scope={null} near />));
        expect(await screen.findByText("Not enough viewers on this server to compare tastes yet.")).toBeInTheDocument();
    });

    it("excluded or disabled: hides itself and tells the story", async () => {
        stubApi(taste({ available: false, consent: "excluded", matches: [] }));
        const onHiddenChange = vi.fn();
        const { container } = render(wrap(<TasteMatchCard year={2026} scope={null} near onHiddenChange={onHiddenChange} />));
        await waitFor(() => expect(onHiddenChange).toHaveBeenCalledWith(true));
        expect(container).toBeEmptyDOMElement();
    });

    it("opting in from the prompt PUTs named and refetches", async () => {
        const { puts } = stubApi(taste({}));
        render(wrap(<TasteMatchCard year={2026} scope={null} near />));
        fireEvent.click(await screen.findByRole("button", { name: "Want to see who you match with?" }));
        fireEvent.click(screen.getByRole("button", { name: "Show my name" }));
        await waitFor(() => expect(puts).toEqual([{ visibility: "named" }]));
        expect(await screen.findByText("Names show only when both of you opted in.")).toBeInTheDocument();
    });
});

describe("TasteConsentDialog", () => {
    it("is labelled, focuses Not now, and maps each button to a visibility", async () => {
        const onChoose = vi.fn(async () => {});
        const onClose = vi.fn();
        render(<TasteConsentDialog isOpen audience="these servers" onClose={onClose} onChoose={onChoose} />);
        expect(screen.getByRole("dialog", { name: "Show your name in taste matches?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Not now" })).toHaveFocus();
        expect(screen.getByText(/everyone with access to these servers can see your name/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Not now" }));
        await waitFor(() => expect(onChoose).toHaveBeenLastCalledWith("pseudonymous"));
        fireEvent.click(screen.getByRole("button", { name: "Show my name" }));
        await waitFor(() => expect(onChoose).toHaveBeenLastCalledWith("named"));
        fireEvent.click(screen.getByRole("button", { name: "Leave me out of taste matches" }));
        await waitFor(() => expect(onChoose).toHaveBeenLastCalledWith("excluded"));
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    it("PUTs the choice with a JSON body", async () => {
        const { puts, fetchMock } = stubApi(taste({}));
        render(wrap(<TasteMatchCard year={2026} scope={null} near />));
        fireEvent.click(await screen.findByRole("button", { name: "Want to see who you match with?" }));
        fireEvent.click(screen.getByRole("button", { name: "Leave me out of taste matches" }));
        await waitFor(() => expect(puts).toEqual([{ visibility: "excluded" }]));
        const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
        expect(put?.[0]).toBe("/api/stats/wrapped/consent");
        expect(new Headers(put?.[1]?.headers).get("Content-Type")).toBe("application/json");
    });
});

describe("TasteSharingControl", () => {
    it("withdraws a named choice with the switch", async () => {
        const { puts } = stubApi(taste({ consent: "named" }));
        render(wrap(<TasteSharingControl year={2026} scope={null} />));
        fireEvent.click(screen.getByRole("button", { name: "Taste privacy" }));
        const toggle = await screen.findByRole("switch", { name: "Show my name in taste matches" });
        expect(toggle).toHaveAttribute("aria-checked", "true");
        fireEvent.click(toggle);
        await waitFor(() => expect(puts).toEqual([{ visibility: "pseudonymous" }]));
        await waitFor(() => expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false"));
    });
});

describe("taste-api helpers", () => {
    it("builds the SWR key and the audience copy", () => {
        expect(tasteKey(2026, null)).toBe("/api/stats/wrapped/taste?year=2026");
        expect(consentAudience({ mode: "combined", serverId: null, servers })).toBe("these servers");
        expect(consentAudience({ mode: "per_server", serverId: "a", servers })).toBe("this server");
        expect(consentAudience(null)).toBe("this server");
    });
});
