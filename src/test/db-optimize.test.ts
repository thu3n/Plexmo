import { describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { OPTIMIZE_INTERVAL_MS, optimizeDatabase, optimizeDatabaseIfDue } from "@/lib/db-optimize";

describe("database optimize", () => {
    it("runs at most once per interval", () => {
        const db = new Database(":memory:");
        const pragma = vi.spyOn(db, "pragma");
        optimizeDatabase(db, 1_000);
        optimizeDatabaseIfDue(db, 1_000 + OPTIMIZE_INTERVAL_MS - 1);
        expect(pragma).toHaveBeenCalledTimes(1);
        optimizeDatabaseIfDue(db, 1_000 + OPTIMIZE_INTERVAL_MS);
        expect(pragma).toHaveBeenCalledTimes(2);
        expect(pragma).toHaveBeenCalledWith("optimize=0x10002");
        db.close();
    });
});
