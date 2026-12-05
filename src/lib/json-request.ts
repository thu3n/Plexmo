import { NextResponse } from "next/server";

/**
 * Strict JSON body reader: requires `Content-Type: application/json` (415
 * otherwise) — a form-encoded cross-site POST can never reach the parser —
 * and answers malformed JSON with 400.
 */
export type JsonBodyResult = { ok: true; body: unknown } | { ok: false; response: NextResponse };

const JSON_CONTENT_TYPE = /^application\/json(\s*;.*)?$/i;

export async function readJsonBody(request: Request): Promise<JsonBodyResult> {
    if (!JSON_CONTENT_TYPE.test(request.headers.get("content-type")?.trim() ?? "")) {
        return { ok: false, response: NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 }) };
    }
    try {
        return { ok: true, body: await request.json() };
    } catch {
        return { ok: false, response: NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }) };
    }
}

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);
