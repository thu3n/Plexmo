import { cookies } from "next/headers";
import { verifyToken } from "@/lib/jwt";
import { validateApiKey } from "@/lib/api-auth";
import { getIdentity, isAdminAnywhere } from "@/lib/identity";
import { hasCompletedSetup } from "@/lib/servers";
import { resolveScope, isOwnerLike, isRevokedScope, type AccessScope } from "@/lib/authz";
import { isWizardAllowedApi } from "@/lib/wizard-allowlist";
import { readSessionTokenFrom } from "@/lib/session-cookie";

export type AuthorizedUser = {
    id: string;
    username: string;
    email: string;
    role?: string;
    isAdmin?: boolean;
    scope: AccessScope;
};

/**
 * The browser session behind this request, or null. Reads `plexmo_session`,
 * falling back to a legacy `token` cookie (re-issued by middleware once it
 * verifies — see src/lib/session-cookie.ts).
 */
async function authorizeSession(request: Request): Promise<AuthorizedUser | null> {
    const { token } = readSessionTokenFrom(await cookies());
    if (!token) return null;
    const sessionPayload = await verifyToken(token);
    if (!sessionPayload) return null;

    // Setup-mode tokens are only valid while the instance has never
    // been configured. The moment a server exists — archived ones
    // included — they die here.
    if (sessionPayload.role === "setup" && hasCompletedSetup()) {
        return null;
    }

    // Onboarding sessions (invite-minted, 30 min) are contained to the
    // wizard's exact API surface — defense in depth behind the same
    // check in middleware.
    if (sessionPayload.role === "onboarding") {
        const { pathname } = new URL(request.url);
        if (!isWizardAllowedApi(pathname, request.method)) {
            return null;
        }
    }

    const scope = resolveScope(sessionPayload);
    // A viewer removed from Settings -> Access (or whose grant
    // expired) still holds a signed 7-day cookie; the grant is the
    // source of truth, so the session dies with it.
    if (isRevokedScope(scope)) {
        return null;
    }

    // Re-fetch from DB to ensure we have the latest admin status —
    // the session token might be stale.
    const identity = getIdentity(sessionPayload.id);
    if (identity) {
        return {
            ...sessionPayload,
            isAdmin: isAdminAnywhere(identity.accountId),
            scope,
        };
    }
    // Fallback to session payload if db lookup fails (unlikely)
    return { ...sessionPayload, scope };
}

/**
 * Verifies if the request is authorized via Session OR API Key.
 * Returns the session user (with resolved access scope) if the session is
 * valid, or a placeholder "API Key User" if the API key is valid.
 * Returns null if unauthorized.
 */
export async function authorizeApiKeyOrSession(request: Request): Promise<AuthorizedUser | null> {
    // 1. Check Session
    const sessionUser = await authorizeSession(request);
    if (sessionUser) return sessionUser;

    // 2. Check API Key. Unscoped by design (the export feeds Wrapperr/Rewrap),
    // but read-only: `isOwnerLike` rejects the `api` role, so requireOwner
    // routes stay closed to keys.
    if (validateApiKey(request)) {
        return {
            id: "apikey",
            username: "API Key",
            email: "apikey@system",
            role: "api",
            scope: { role: "api", serverIds: "all" },
        };
    }

    return null;
}

export { isOwnerLike };

/**
 * Instance-administration gate: authorize, then apply `isOwnerLike` (see
 * src/lib/authz.ts for the exact policy). Returns null on deny.
 */
export async function requireOwner(request: Request): Promise<AuthorizedUser | null> {
    const user = await authorizeApiKeyOrSession(request);
    if (!user || !isOwnerLike(user)) return null;
    return user;
}

/**
 * Personal-data gate (consent, share links, taste match): a real signed-in
 * person, never an API key. Keys are shared bearer credentials that travel in
 * query strings — they must not act as, or read the private choices of, any
 * one user. Returns null on deny (answer 401).
 */
export async function requireSession(request: Request): Promise<AuthorizedUser | null> {
    const user = await authorizeSession(request);
    if (!user || user.scope.role === "api") return null;
    return user;
}
