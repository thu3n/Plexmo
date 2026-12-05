import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SHARE_PAGE_HEADERS, SHARE_PAGE_SOURCE } from "@/lib/share-page-headers";
import type { SharePayload } from "@/lib/stats/wrapped-share-payload";

const { resolveShareToken, allowShareLookup } = vi.hoisted(() => ({
    resolveShareToken: vi.fn(),
    allowShareLookup: vi.fn(() => true),
}));

vi.mock("@/lib/stats/wrapped-share", () => ({ resolveShareToken }));
vi.mock("@/lib/stats/wrapped-share-http", async () => ({
    allowShareLookup,
    SHARE_RESPONSE_HEADERS: (await vi.importActual<typeof import("@/lib/stats/wrapped-share-http")>("@/lib/stats/wrapped-share-http"))
        .SHARE_RESPONSE_HEADERS,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
    notFound: () => {
        throw new Error("NEXT_NOT_FOUND");
    },
}));

import { loadPublicShare } from "@/features/wrapped/server/load-public-share";
import SharePage, { generateMetadata } from "@/app/share/[token]/page";
import { SHARE_RESPONSE_HEADERS } from "@/lib/stats/wrapped-share-http";

const payload: SharePayload = {
    version: 1,
    userName: "Alice",
    year: 2026,
    totals: { plays: 40, seconds: 360_000, activeDays: 20, titles: 12 },
    topShows: [{ title: "Severance", year: 2022, image: 0 }],
    topMovies: [],
    topGenre: "Drama",
    personality: null,
    longestStreakDays: 9,
    binge: null,
    cast: null,
    images: [{ serverId: "secret-server", path: "/library/metadata/1/thumb/2" }],
};

const props = (token: string) => ({ params: Promise.resolve({ token }) });

beforeEach(() => {
    resolveShareToken.mockReset();
    allowShareLookup.mockReturnValue(true);
});

describe("loadPublicShare", () => {
    it("returns null for an unknown token and when rate limited", () => {
        resolveShareToken.mockReturnValue(null);
        expect(loadPublicShare("bad", { headers: new Headers() })).toBeNull();
        resolveShareToken.mockReturnValue({ id: "x", payload });
        allowShareLookup.mockReturnValue(false);
        expect(loadPublicShare("good", { headers: new Headers() })).toBeNull();
    });

    it("strips the internal image list and counts the view", () => {
        resolveShareToken.mockReturnValue({ id: "x", payload });
        const result = loadPublicShare("good", { headers: new Headers() });
        expect(result).not.toHaveProperty("images");
        expect(resolveShareToken).toHaveBeenCalledWith("good", { countView: true });
    });
});

describe("/share/[token] page", () => {
    it("is notFound for a bad token", async () => {
        resolveShareToken.mockReturnValue(null);
        await expect(SharePage(props("bad"))).rejects.toThrow("NEXT_NOT_FOUND");
    });

    it("renders the read-only summary with share-image posters and no server data", async () => {
        resolveShareToken.mockReturnValue({ id: "x", payload });
        const { container } = render(await SharePage(props("tok")));
        expect(screen.getByText("Alice's year")).toBeInTheDocument();
        expect(screen.getByText("Severance")).toBeInTheDocument();
        expect(container.querySelector("img")?.getAttribute("src")).toBe("/api/share/image?t=tok&i=0&w=360&h=540");
        expect(container.innerHTML).not.toContain("secret-server");
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("sets noindex metadata with a minimal title", async () => {
        resolveShareToken.mockReturnValue({ id: "x", payload });
        const meta = await generateMetadata(props("tok2"));
        expect(meta.title).toBe("Plexmo Rewind 2026");
        expect(meta.robots).toEqual({ index: false, follow: false, noarchive: true });
        expect(meta.openGraph).toBeUndefined();
    });
});

describe("share page headers", () => {
    it("matches the public share API's privacy headers and adds DENY framing", () => {
        const byKey = Object.fromEntries(SHARE_PAGE_HEADERS.map((h) => [h.key, h.value]));
        for (const [key, value] of Object.entries(SHARE_RESPONSE_HEADERS)) expect(byKey[key]).toBe(value);
        expect(byKey["X-Frame-Options"]).toBe("DENY");
        expect(SHARE_PAGE_SOURCE).toBe("/share/:token");
    });
});
