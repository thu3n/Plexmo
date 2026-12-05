import { resolveShareToken } from "@/lib/stats/wrapped-share";
import { toPublicSharePayload, type PublicSharePayload } from "@/lib/stats/wrapped-share-payload";
import { allowShareLookup } from "@/lib/stats/wrapped-share-http";

/**
 * Server-side data for the public /share/[token] page. Same rules as
 * GET /api/share/view: rate limited per client and globally, then the token
 * must resolve (format, hash, expiry, revocation, sharing switch, creator
 * still authorized). Every failure is null, which the page turns into the
 * same notFound() — nothing about a link is probeable.
 */
export function loadPublicShare(
    token: string,
    request: { headers: Pick<Headers, "get"> },
    options: { countView: boolean } = { countView: true },
): PublicSharePayload | null {
    if (!allowShareLookup(request)) return null;
    const share = resolveShareToken(token, { countView: options.countView });
    return share ? toPublicSharePayload(share.payload) : null;
}
