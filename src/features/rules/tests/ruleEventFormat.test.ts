import { describe, expect, it } from "vitest";
import { describeEventAction } from "@/features/rules/utils/ruleEventFormat";
import type { RuleEventEntry } from "@/features/rules/types";

const event = (overrides: Partial<RuleEventEntry>): RuleEventEntry => ({
    id: 1, userId: "u", username: null, serverId: null, serverName: null,
    triggeredAt: "2026-12-03", endedAt: null, enforced: true, count: null, limit: 120,
    sessionTitle: "Movie", scheduleType: null, terminateAttempts: null,
    ...overrides,
});

describe("describeEventAction", () => {
    it("shows repeated terminate attempts so a surviving stream is visible", () => {
        expect(describeEventAction(event({ terminateAttempts: 3 }))).toBe("Terminated ×3");
        expect(describeEventAction(event({ terminateAttempts: 1 }))).toBe("Terminated");
        expect(describeEventAction(event({ terminateAttempts: null }))).toBe("Terminated");
        expect(describeEventAction(event({ enforced: false }))).toBe("Logged");
    });
});
