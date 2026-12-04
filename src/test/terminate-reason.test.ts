import { describe, expect, it } from "vitest";
import { DEFAULT_TERMINATE_REASON, TERMINATE_REASON_MAX_LENGTH, normalizeTerminateReason } from "@/lib/terminate-reason";

describe("normalizeTerminateReason", () => {
    it("falls back to the default for missing, blank or non-string input", () => {
        for (const raw of [undefined, null, 42, {}, "", "   \n\t "]) {
            expect(normalizeTerminateReason(raw)).toBe(DEFAULT_TERMINATE_REASON);
        }
    });

    it("keeps a normal message and flattens it to one trimmed line", () => {
        expect(normalizeTerminateReason("  Server maintenance,\nback in 10 min  ")).toBe("Server maintenance, back in 10 min");
    });

    it("caps the length", () => {
        expect(normalizeTerminateReason("x".repeat(500))).toHaveLength(TERMINATE_REASON_MAX_LENGTH);
    });
});
