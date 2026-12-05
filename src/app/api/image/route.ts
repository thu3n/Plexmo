import { NextRequest, NextResponse } from "next/server";
import { authorizeApiKeyOrSession } from "@/lib/auth-guard";
import { checkImageRequest, serveProxiedImage } from "@/lib/image-proxy";
import { parseImageDim } from "@/lib/image-proxy-paths";

/**
 * Image proxy for posters/art (relative PMS paths + serverId, fetched with the
 * server's admin token) and plex.tv avatars (absolute URLs, strict allowlist).
 * Validation, fetch limits and caching live in src/lib/image-proxy*.ts.
 */
export async function GET(request: NextRequest) {
    const user = await authorizeApiKeyOrSession(request);
    if (!user) {
        return new NextResponse("Unauthorized", { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const path = searchParams.get("path");
    const serverId = searchParams.get("serverId");

    if (!path || (!serverId && !path.startsWith("http"))) {
        return new NextResponse("Missing path or serverId", { status: 400 });
    }

    const check = checkImageRequest(path, serverId, user.scope);
    if (!check.ok) {
        return new NextResponse(check.message, { status: check.status });
    }

    return serveProxiedImage(check.upstream, {
        w: parseImageDim(searchParams.get("w")),
        h: parseImageDim(searchParams.get("h")),
        ifNoneMatch: request.headers.get("if-none-match"),
    });
}
