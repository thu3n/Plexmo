import { createFixedWindowLimiter } from "@/lib/rate-limit";
import { clientKeyFromRequest } from "@/lib/client-key";

/** Attempt limiter for the public invite endpoints (validate + redeem). */

const WINDOW_MS = 60 * 1000;
const MAX_ATTEMPTS = 10;
const MAX_TRACKED_KEYS = 1000;

const inviteLimiter = createFixedWindowLimiter({
    windowMs: WINDOW_MS,
    maxPerKey: MAX_ATTEMPTS,
    maxTrackedKeys: MAX_TRACKED_KEYS,
});

export const allowInviteAttempt = (key: string, now = Date.now()): boolean => inviteLimiter.allow(key, now);

/** Test hook. */
export const resetInviteThrottle = (): void => inviteLimiter.reset();

/** Client key for the throttle; see src/lib/client-key.ts for the trust model. */
export const throttleKeyFromRequest = (request: Request): string => clientKeyFromRequest(request);
