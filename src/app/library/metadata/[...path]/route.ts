import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authorizeApiKeyOrSession } from "@/lib/auth-guard";
import { canAccessServer } from "@/lib/authz";
import { serveProxiedImage } from "@/lib/image-proxy";
import { isAllowedPmsPath } from "@/lib/image-proxy-paths";

/** A ratingKey can exist on several servers; enough to find one in scope. */
const MAX_OWNER_CANDIDATES = 20;

type OwnerRow = { serverId: string };

// Handle /library/metadata/[...path]
// Example: http://localhost:3000/library/metadata/1064/thumb/1700000000
// params.path = ['1064', 'thumb', '1700000000']
export async function GET(
    req: NextRequest,
    props: { params: Promise<{ path: string[] }> }
) {
    const user = await authorizeApiKeyOrSession(req);
    if (!user) {
        return new NextResponse("Unauthorized", { status: 401 });
    }
    const params = await props.params;

    const pathSegments = params.path;
    if (!pathSegments || pathSegments.length === 0) {
        return new NextResponse("Invalid Path", { status: 400 });
    }
    // Same image-shape allowlist as /api/image: Next hands us DECODED
    // segments, so the strict segment class also refuses smuggled "/" or "..".
    const path = `/library/metadata/${pathSegments.join("/")}`;
    if (!isAllowedPmsPath(path)) {
        return new NextResponse("Invalid Path", { status: 400 });
    }

    const ratingKey = pathSegments[0];

    // Find which server owns this ratingKey via media_sources (the
    // per-server ratingKey -> canonical media mapping). The URL shape carries
    // no serverId, so a cross-server ratingKey collision is inherently
    // ambiguous here — any owning server inside the caller's scope serves.
    const owners = db.prepare<[string, number], OwnerRow>(`
        SELECT ms.serverId AS serverId
        FROM media_sources ms
        JOIN servers s ON ms.serverId = s.id
        WHERE ms.ratingKey = ? AND s.archivedAt IS NULL
        LIMIT ?
    `).all(ratingKey, MAX_OWNER_CANDIDATES);

    // Fallback: items not yet canonicalized (e.g. Live TV) may still be in an
    // active session or recent history row.
    const candidates = owners.length > 0 ? owners : db.prepare<[string, number], OwnerRow>(`
        SELECT h.serverId AS serverId
        FROM activity_history h
        JOIN servers s ON h.serverId = s.id
        WHERE h.ratingKey = ? AND s.archivedAt IS NULL
        ORDER BY h.startTime DESC
        LIMIT ?
    `).all(ratingKey, MAX_OWNER_CANDIDATES);

    const owner = candidates.find((row) => canAccessServer(user.scope, row.serverId));
    if (!owner) {
        return new NextResponse("Item not found or Server unknown", { status: 404 });
    }

    return serveProxiedImage(
        { kind: "pms", serverId: owner.serverId, path },
        { ifNoneMatch: req.headers.get("if-none-match") },
    );
}
