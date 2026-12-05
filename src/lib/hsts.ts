/**
 * Strict-Transport-Security, decided at RUNTIME in middleware rather than in
 * next.config headers(): Docker images are built once with a URL Base
 * placeholder, so whether the instance runs under a subfolder is only known
 * after the entrypoint rewrites BASE_PATH at container start.
 *
 * Under a URL Base Plexmo is a guest on someone else's domain — HSTS is a
 * host-wide policy, so it is omitted there. No `preload`: that is a
 * commitment for the whole registrable domain, which a self-hosted app
 * cannot make on the operator's behalf.
 */
export const HSTS_HEADER = "Strict-Transport-Security";
const HSTS_MAX_AGE_S = 63_072_000;
const HSTS_VALUE = `max-age=${HSTS_MAX_AGE_S}; includeSubDomains`;

export const hstsHeaderValue = (basePath: string): string | null => (basePath ? null : HSTS_VALUE);

export function applyHsts<T extends { headers: Headers }>(response: T, basePath: string): T {
    const value = hstsHeaderValue(basePath);
    if (value) response.headers.set(HSTS_HEADER, value);
    return response;
}
