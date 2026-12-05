import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import type { ReactNode } from "react";
import { ShareLinksSheet } from "@/features/wrapped/components/share/ShareLinksSheet";
import { RewindSettingsPanel } from "@/features/settings/components/rewind/RewindSettingsPanel";
import { LanguageProvider } from "@/components/LanguageContext";
import { FeedbackProvider } from "@/components/ui/Feedback";
import type { ShareListItem } from "@/lib/stats/wrapped-share";

afterEach(() => {
    vi.unstubAllGlobals();
});

const wrap = (ui: ReactNode) => (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <LanguageProvider>
            <FeedbackProvider>{ui}</FeedbackProvider>
        </LanguageProvider>
    </SWRConfig>
);

const jsonResponse = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const DAY = 86_400_000;

const link = (over: Partial<ShareListItem> = {}): ShareListItem => ({
    id: "l1",
    year: 2026,
    createdAt: Date.now(),
    expiresAt: Date.now() + 30 * DAY - 1000,
    revokedAt: null,
    viewCount: 2,
    status: "active",
    ...over,
});

describe("ShareLinksSheet", () => {
    it("creates a link with the chosen expiry and copies its full URL", async () => {
        let list: ShareListItem[] = [];
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (init?.method === "POST") {
                list = [link({ id: "new", expiresAt: Date.now() + 7 * DAY - 1000 })];
                return jsonResponse({ id: "new", path: "/share/TOKEN", expiresAt: list[0].expiresAt }, 201);
            }
            return jsonResponse(list);
        });
        vi.stubGlobal("fetch", fetchMock);
        const writeText = vi.fn(async () => {});
        Object.assign(navigator, { clipboard: { writeText } });

        render(wrap(<ShareLinksSheet isOpen onClose={() => {}} year={2026} serverId="a" />));
        expect(await screen.findByText("No links yet.")).toBeInTheDocument();
        expect(screen.getByLabelText("Expires after")).toHaveValue("30");

        fireEvent.change(screen.getByLabelText("Expires after"), { target: { value: "7" } });
        fireEvent.click(screen.getByRole("button", { name: "Create link" }));
        const copyButton = await screen.findByRole("button", { name: "Copy link for Rewind 2026" });
        const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
        expect(post?.[0]).toBe("/api/stats/wrapped/shares");
        expect(JSON.parse(String(post?.[1]?.body))).toEqual({ year: 2026, server: "a", expiresInDays: 7 });
        expect(screen.getByText(/Expires in 7 days/)).toBeInTheDocument();

        fireEvent.click(copyButton);
        await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/TOKEN`));
        expect(await screen.findByText("Copied")).toBeInTheDocument();
    });

    it("revokes a link only after confirming", async () => {
        let list = [link()];
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (init?.method === "DELETE") {
                list = [link({ status: "revoked", revokedAt: Date.now() })];
                return jsonResponse(null, 204);
            }
            return jsonResponse(list);
        });
        vi.stubGlobal("fetch", fetchMock);

        render(wrap(<ShareLinksSheet isOpen onClose={() => {}} year={2026} serverId={null} />));
        fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
        expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
        const confirmGroup = screen.getByRole("group", { name: "Confirm revoke" });
        fireEvent.click(within(confirmGroup).getByRole("button", { name: "Yes, revoke" }));
        expect(await screen.findByText(/Revoked/)).toBeInTheDocument();
        const del = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
        expect(del?.[0]).toBe("/api/stats/wrapped/shares/l1");
    });

    it("explains 403 (sharing off) and 429 (cap) errors", async () => {
        let createStatus = 429;
        vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
            if (init?.method === "POST") {
                return createStatus === 429
                    ? jsonResponse({ error: "Too many active share links" }, 429)
                    : jsonResponse({ error: "Sharing is disabled" }, 403);
            }
            return jsonResponse([]);
        }));
        render(wrap(<ShareLinksSheet isOpen onClose={() => {}} year={2026} serverId={null} />));
        fireEvent.click(await screen.findByRole("button", { name: "Create link" }));
        expect(await screen.findByText(/maximum number of active links/)).toBeInTheDocument();
        createStatus = 403;
        fireEvent.click(screen.getByRole("button", { name: "Create link" }));
        expect(await screen.findByText(/Share links are turned off/)).toBeInTheDocument();
    });
});

describe("RewindSettingsPanel reset", () => {
    it("confirms, DELETEs and reports how many choices were reset", async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (url.endsWith("/api/servers")) return jsonResponse({ servers: [] });
            if (init?.method === "DELETE") return jsonResponse({ reset: 4 });
            return jsonResponse({ scopeMode: "combined", tasteEnabled: true, sharingEnabled: true });
        });
        vi.stubGlobal("fetch", fetchMock);
        render(wrap(<RewindSettingsPanel />));

        fireEvent.click(await screen.findByRole("button", { name: "Reset all taste-match choices" }));
        const dialog = await screen.findByRole("dialog", { name: "Reset everyone's taste-match choices?" });
        expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
        fireEvent.click(within(dialog).getByRole("button", { name: "Reset choices" }));

        expect(await screen.findByRole("status")).toHaveTextContent("Reset 4 taste-match choices");
        expect(screen.getAllByText("Reset 4 taste-match choices")).toHaveLength(2);
        const del = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
        expect(del?.[0]).toBe("/api/settings/wrapped/consent");
    });
});
