import { describe, expect, it, vi } from "vitest";
import type { PlexSession } from "@/lib/plex";

const instances: unknown[] = [];
vi.mock("@/lib/rules/rules-crud", () => ({ getRuleInstances: () => instances }));
// Scope: rule "user-only" applies to sessions of acc-1 only; others to everyone.
vi.mock("@/lib/rules/enforcement/context", () => ({
    resolveRuleScope: (instance: { id: string }, sessions: PlexSession[]) => ({
        scopedUsers: [{ sessions: instance.id === "user-only" ? sessions.filter((s) => s.userId === "acc-1") : sessions }],
    }),
}));

import { pausedStopAfterMinutes } from "@/lib/rules/paused-countdown";

const session = (id: string, userId: string, state: string) => ({ id, userId, state }) as unknown as PlexSession;
const rule = (id: string, limit: number, extra: Record<string, unknown> = {}) => ({
    id, type: "kill_paused_streams", enabled: true, settings: { limit, enforce: true }, ...extra,
});

describe("pausedStopAfterMinutes", () => {
    const sessions = [session("s1", "acc-1", "paused"), session("s2", "acc-2", "paused"), session("s3", "acc-1", "playing")];

    it("ignores disabled, flag-only and other rule types", () => {
        instances.splice(0, instances.length,
            rule("off", 30, { enabled: false }),
            { ...rule("flag", 30), settings: { limit: 30, enforce: false } },
            { ...rule("other", 30), type: "max_concurrent_streams" },
        );
        expect(pausedStopAfterMinutes(sessions).size).toBe(0);
    });

    it("applies to paused sessions in scope, strictest rule wins", () => {
        instances.splice(0, instances.length, rule("global", 120), rule("user-only", 45));
        const limits = pausedStopAfterMinutes(sessions);
        expect(limits.get("s1")).toBe(45);
        expect(limits.get("s2")).toBe(120);
        expect(limits.has("s3")).toBe(false);
    });
});
