import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyToken } from "@/lib/jwt";
import { isWizardAllowedApi } from "@/lib/wizard-allowlist";
import { isPublicPath, isStaticAssetPath } from "@/lib/middleware-paths";
import { APP_ROOT, BASE_PATH, withBase } from "@/lib/base-path";
import { enforceSameOrigin } from "@/lib/csrf";
import { applyHsts } from "@/lib/hsts";
import { dropVerifiedLegacyCookie } from "@/lib/legacy-session";
import {
    SETUP_COOKIE,
    clearSessionCookie,
    clearSetupCookie,
    LEGACY_SESSION_COOKIE,
    migrateLegacySessionCookie,
    readSessionToken,
    setSetupCookie,
} from "@/lib/session-cookie";

export async function middleware(request: NextRequest) {
    return applyHsts(await route(request), BASE_PATH);
}

async function route(request: NextRequest): Promise<NextResponse> {
    const { pathname } = request.nextUrl;

    if (isStaticAssetPath(pathname)) {
        return NextResponse.next();
    }

    // Before anything else: public paths (login, invites) need it most, as
    // they act without a session cookie.
    const csrfDenied = enforceSameOrigin(request, pathname);
    if (csrfDenied) return csrfDenied;

    const port = process.env.PORT || "3000";
    const localApiUrl = `http://127.0.0.1:${port}`;

    // Optimization: Skip setup check for setup APIs to avoid recursion/double-hits
    // STRICT SECURITY: Only allow the status check and the bare liveness probe
    // (which must answer in setup mode too, or Docker marks a fresh container
    // unhealthy), nothing else.
    if (pathname === "/api/setup/status" || pathname === "/api/health") {
        return NextResponse.next();
    }

    // Optimization: Check for setup cookie to avoid API spam
    const setupCookie = request.cookies.get(SETUP_COOKIE);
    let isConfigured = !!setupCookie;
    let shouldSetCookie = false;
    let staleSetupCookie = false;

    const fetchConfigured = async (): Promise<boolean | null> => {
        try {
            const setupRes = await fetch(`${localApiUrl}${withBase("/api/setup/status")}`, { cache: 'no-store' });
            if (setupRes.ok) {
                const { configured } = await setupRes.json();
                return configured === true;
            }
        } catch {
            // Status route unreachable — leave the current belief unchanged.
        }
        return null;
    };

    if (!isConfigured) {
        const live = await fetchConfigured();
        if (live === true) {
            isConfigured = true;
            shouldSetCookie = true;
        }
    } else if (pathname.startsWith("/setup") || pathname === "/login") {
        // The 30-day setup cookie survives an instance RESET behind the same
        // URL (wiped config volume, restore to a fresh box). Trusting it here
        // would make onboarding unreachable: /setup would bounce to /login
        // forever until the user clears site storage. These two pages are cold
        // paths, so re-verify against the live status and heal the cookie.
        const live = await fetchConfigured();
        if (live === false) {
            isConfigured = false;
            staleSetupCookie = true;
        }
    }

    let response: NextResponse;
    let invalidOwnCookie = false;
    let legacyTokenToMigrate: string | null = null;
    let legacyLeftover = false;

    // 1. Force Setup if NOT configured
    if (!isConfigured) {
        // A never-configured instance has no credentials to check against, so
        // the wizard's own API surface is open — but only that surface. Waving
        // through all of /api/* would expose every unguarded route to anyone
        // who can reach the container.
        if (pathname.startsWith("/api/")) {
            response = isWizardAllowedApi(pathname, request.method)
                ? NextResponse.next()
                : NextResponse.json({ error: "Forbidden" }, { status: 403 });
        } else if (pathname.startsWith("/setup")) {
            response = NextResponse.next();
        } else {
            // Redirect everything else to /setup
            response = NextResponse.redirect(new URL(withBase("/setup"), request.url));
        }
    }
    // 2. If Configured, Prevent access to /setup
    else if (pathname.startsWith("/setup")) {
        response = NextResponse.redirect(new URL(withBase("/login"), request.url));
    }
    // 3. Normal App Logic (Auth)
    else {
        const session = readSessionToken(request);
        let user = null;

        if (session.token) {
            user = await verifyToken(session.token);
            // An unverifiable plexmo_session is dead weight (expired, or the
            // instance was reset and signs with a new secret) — delete it so
            // the browser stops resending garbage. An unverifiable LEGACY
            // `token` is never deleted: it may belong to a neighbour app.
            invalidOwnCookie = !user && !session.legacy;
            // LEGACY (removable after the next minor release): a verified
            // pre-1.4 `token` cookie is re-issued under the new name, and one
            // left beside a valid new cookie is dropped if it verifies.
            if (user && session.legacy) legacyTokenToMigrate = session.token;
            legacyLeftover = !!user && !session.legacy && !!request.cookies.get(LEGACY_SESSION_COOKIE);
        }

        // Onboarding sessions (invite-minted) are contained to the wizard:
        // API calls outside the exact allowlist are refused here — this
        // covers every route regardless of its internal auth style — and
        // page requests resume the wizard instead of reaching the app.
        if (user?.role === "onboarding") {
            if (pathname.startsWith("/api/")) {
                response = isWizardAllowedApi(pathname, request.method)
                    ? NextResponse.next()
                    : NextResponse.json({ error: "Forbidden" }, { status: 403 });
            } else if (pathname.startsWith("/invite")) {
                response = NextResponse.next();
            } else {
                response = NextResponse.redirect(new URL(withBase("/invite/continue"), request.url));
            }
        }
        // If user is NOT logged in and tries to access a protected route.
        // API calls must get machine-readable 401 JSON — fetch() follows a 307
        // to /login silently, handing the login page's HTML to res.json()
        // (Safari surfaces that as "The string did not match the expected
        // pattern"). Only page navigations are redirected.
        else if (!user && !isPublicPath(pathname)) {
            response = pathname.startsWith("/api/")
                ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
                : NextResponse.redirect(new URL(withBase("/login"), request.url));
        }
        // If user IS logged in and tries to access Login page -> Redirect to Dashboard
        else if (user && pathname === "/login") {
            response = NextResponse.redirect(new URL(APP_ROOT, request.url));
        } else {
            response = NextResponse.next();
        }
    }

    // Apply the setup cookie if we just discovered we are configured
    if (shouldSetCookie) setSetupCookie(response, request);
    // Self-heal browser state left over from a previous instance at this URL.
    if (staleSetupCookie) clearSetupCookie(response, request);
    if (invalidOwnCookie) clearSessionCookie(response, request);
    if (legacyTokenToMigrate) migrateLegacySessionCookie(response, request, legacyTokenToMigrate);
    if (legacyLeftover) await dropVerifiedLegacyCookie(response, request, request.cookies);

    return response;
}

// Configure which paths the middleware runs on
export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - api (except api/auth which we handle manually above, wait, we want to protect other APIs!)
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - api/settings/import/plexmo (bypass body size limit for large imports;
         *   it runs its own auth AND CSRF check — enforced by api-route-guards.test.ts)
         */
        // The bare root, listed explicitly: under a URL Base the pattern below
        // compiles to "^/base/..." and misses "/base" itself.
        "/",
        "/((?!_next/static|_next/image|favicon.ico|api/settings/import/plexmo).*)",
    ],
};