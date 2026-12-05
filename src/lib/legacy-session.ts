import { verifyToken } from "@/lib/jwt";
import {
    LEGACY_SESSION_COOKIE,
    deleteLegacySessionCookie,
    type CookieReader,
} from "@/lib/session-cookie";

/**
 * LEGACY (removable after the next minor release, with LEGACY_SESSION_COOKIE).
 *
 * Deletes a pre-1.4 `token` cookie, but only when it verifies against our
 * signing key — an unverifiable one may belong to a neighbour app on the same
 * domain. Called wherever plexmo_session is (re)written or cleared: a
 * still-valid legacy token left behind would otherwise act as a fallback
 * session after logout.
 */
export async function dropVerifiedLegacyCookie(
    res: Parameters<typeof deleteLegacySessionCookie>[0],
    req: Parameters<typeof deleteLegacySessionCookie>[1],
    store: CookieReader,
): Promise<void> {
    const legacy = store.get(LEGACY_SESSION_COOKIE)?.value;
    if (legacy && (await verifyToken(legacy))) deleteLegacySessionCookie(res, req);
}
