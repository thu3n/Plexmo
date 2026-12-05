// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

const guard = { owner: false };
vi.mock("@/lib/auth-guard", () => ({
    requireOwner: async () => (guard.owner ? { id: "o", scope: { role: "owner", serverIds: "all" } } : null),
}));

import { db } from "@/lib/db";
import { GET, PUT } from "@/app/api/settings/wrapped/route";
import {
    WRAPPED_PSEUDONYM_SALT_KEY, getOrCreatePseudonymSalt, getWrappedSettings,
} from "@/lib/stats/wrapped-settings";
import { parseWrappedSettingsPatch } from "@/lib/stats/wrapped-settings-validation";

const URL_PATH = "http://localhost/api/settings/wrapped";
const put = (body: unknown) =>
    PUT(new Request(URL_PATH, { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
    guard.owner = false;
    db.prepare("DELETE FROM settings").run();
});

describe("wrapped settings", () => {
    it("defaults to combined scope, taste on, sharing off", () => {
        expect(getWrappedSettings()).toEqual({ scopeMode: "combined", tasteEnabled: true, sharingEnabled: false });
    });

    it("ignores a corrupt stored value", () => {
        db.prepare("INSERT INTO settings (key, value) VALUES ('wrapped_scope_mode', 'galaxy'), ('wrapped_sharing_enabled', 'yes')").run();
        expect(getWrappedSettings()).toMatchObject({ scopeMode: "combined", sharingEnabled: false });
    });

    it("creates the pseudonym salt once and keeps it", () => {
        const first = getOrCreatePseudonymSalt();
        expect(first).toHaveLength(32);
        expect(getOrCreatePseudonymSalt().equals(first)).toBe(true);
    });
});

describe("parseWrappedSettingsPatch", () => {
    it("accepts a valid subset", () => {
        expect(parseWrappedSettingsPatch({ sharingEnabled: true })).toEqual({ ok: true, value: { sharingEnabled: true } });
    });

    it.each([
        [null],
        [[]],
        [{}],
        [{ scopeMode: "everything" }],
        [{ tasteEnabled: "1" }],
        [{ sharingEnabled: 1 }],
        [{ wrapped_pseudonym_salt: "x" }],
    ])("rejects %j", (body) => {
        expect(parseWrappedSettingsPatch(body).ok).toBe(false);
    });
});

describe("GET/PUT /api/settings/wrapped", () => {
    it("refuses anyone but the owner", async () => {
        expect((await GET(new Request(URL_PATH))).status).toBe(403);
        expect((await put({ sharingEnabled: true })).status).toBe(403);
        expect(getWrappedSettings().sharingEnabled).toBe(false);
    });

    it("lets the owner read and update, returning the stored result", async () => {
        guard.owner = true;
        expect(await (await GET(new Request(URL_PATH))).json()).toEqual({ scopeMode: "combined", tasteEnabled: true, sharingEnabled: false });
        const res = await put({ scopeMode: "per_server", sharingEnabled: true });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ scopeMode: "per_server", tasteEnabled: true, sharingEnabled: true });
        expect(getWrappedSettings().scopeMode).toBe("per_server");
    });

    it("rejects malformed bodies with 400 and changes nothing", async () => {
        guard.owner = true;
        expect((await put("{not json")).status).toBe(400);
        expect((await put({ scopeMode: "per_server", tasteEnabled: "no" })).status).toBe(400);
        expect(getWrappedSettings().scopeMode).toBe("combined");
    });

    it("never returns the pseudonym salt", async () => {
        guard.owner = true;
        getOrCreatePseudonymSalt();
        const salt = db.prepare("SELECT value FROM settings WHERE key = ?").get(WRAPPED_PSEUDONYM_SALT_KEY) as { value: string };
        const body = JSON.stringify(await (await GET(new Request(URL_PATH))).json());
        expect(body).not.toContain(salt.value);
        expect(body).not.toContain("salt");
    });
});
