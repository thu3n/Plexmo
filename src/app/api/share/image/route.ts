import { serveProxiedImage } from "@/lib/image-proxy";
import { isAllowedPmsPath, parseImageDim } from "@/lib/image-proxy-paths";
import { resolveShareToken } from "@/lib/stats/wrapped-share";
import { allowShareLookup, shareNotFound, shareRateLimited, withShareHeaders } from "@/lib/stats/wrapped-share-http";

export const dynamic = "force-dynamic";

const IMAGE_INDEX_PATTERN = /^\d{1,3}$/;
const NOT_MODIFIED = 304;

/**
 * GET /api/share/image?t=<token>&i=<index>&w=&h= — PUBLIC (exact path in
 * PUBLIC_API_PATHS). Serves ONLY `payload.images[i]` of a valid share link —
 * the caller picks an index, never a path or server — via the shared image
 * proxy. Image fetches do not count as views. Any failure, including an
 * upstream error, is the same 404 as an unknown token.
 */
export async function GET(request: Request) {
    if (!allowShareLookup(request)) return shareRateLimited();

    const { searchParams } = new URL(request.url);
    const rawIndex = searchParams.get("i") ?? "";
    if (!IMAGE_INDEX_PATTERN.test(rawIndex)) return shareNotFound();

    const share = resolveShareToken(searchParams.get("t"), { countView: false });
    const ref = share?.payload.images[Number(rawIndex)];
    if (!ref || !isAllowedPmsPath(ref.path)) return shareNotFound();

    const response = await serveProxiedImage(
        { kind: "pms", serverId: ref.serverId, path: ref.path },
        {
            w: parseImageDim(searchParams.get("w")),
            h: parseImageDim(searchParams.get("h")),
            ifNoneMatch: request.headers.get("if-none-match"),
        },
    );
    if (!response.ok && response.status !== NOT_MODIFIED) return shareNotFound();
    return withShareHeaders(response);
}
