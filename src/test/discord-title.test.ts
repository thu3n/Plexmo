import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

import { notificationTitle, sessionVars } from "@/lib/discord";
import type { PlexSession } from "@/lib/plex";

describe("notification titles", () => {
    it("names the show once for episodes and appends the episode marker", () => {
        const session = {
            title: "Severance - Season 2 • Hello, Ms. Cobel",
            grandparentTitle: "Severance",
            subtitle: "S2 E1",
        } as PlexSession;
        expect(sessionVars(session).title).toBe("Severance - Season 2 • Hello, Ms. Cobel - S2 E1");
    });

    it("uses the bare title for movies", () => {
        expect(notificationTitle("Whalefall", undefined)).toBe("Whalefall");
    });
});
