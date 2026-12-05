import { db } from "../db";
import { getAllTasteConsents, getTasteConsent, type TasteConsent, type TasteVisibility } from "./wrapped-consent";
import { pseudonymFor } from "./wrapped-pseudonym";
import { getOrCreatePseudonymSalt, getWrappedTasteEnabled } from "./wrapped-settings";
import { rankTasteMatches, type ScoredMatch } from "./wrapped-taste";
import { MIN_TASTE_PLAYS, getTasteMatrix, getTitleNames } from "./wrapped-taste-query";

/**
 * Taste-match response for ONE viewer, with the masking rules applied. Never
 * cached: consent is read on every call, so a change is immediate.
 * - A target's real name/avatar shows only when viewer AND target are `named`
 *   (`unset` counts as pseudonymous). Otherwise a per-viewer pseudonym.
 * - Pseudonymous rows: score rounded to 5 %, at most 3 shared genres, no titles.
 * - Named↔named rows may add up to 3 shared titles.
 * - `excluded` users are never candidates; fewer than 3 others → unavailable
 *   (a pool that small would let the viewer re-identify people).
 * - An `excluded` viewer gets no matches either (reciprocity) — available
 *   false without a reason; the `consent` field explains it.
 */

export const MIN_TASTE_POOL = 3;
export const MAX_SHARED_GENRES = 3;
export const MAX_SHARED_TITLES = 3;
const PSEUDONYM_SCORE_STEP = 5;
const PERCENT = 100;

export type TasteUnavailableReason = "disabled" | "pool_too_small" | "not_enough_plays";

export type TasteMatch = {
    label: string;
    named: boolean;
    thumb: string | null;
    scorePct: number;
    sharedGenres: string[];
    sharedTitles: string[];
};

export type TasteResponse = {
    enabled: boolean;
    available: boolean;
    reason?: TasteUnavailableReason;
    consent: TasteConsent;
    matches: TasteMatch[];
};

export type TasteRequest = { viewerId: string; year: number; serverIds: string[] | undefined; cacheKey: string };

type IdentityRow = { title: string | null; username: string | null; thumb: string | null };

const identityOf = (accountId: string): IdentityRow | undefined =>
    db.prepare("SELECT title, username, thumb FROM user_identities WHERE accountId = ?").get(accountId) as IdentityRow | undefined;

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

const isNamed = (consent: TasteVisibility | TasteConsent | undefined) => consent === "named";

const toRow = (match: ScoredMatch, req: TasteRequest, named: boolean, salt: () => Buffer): TasteMatch => {
    const pct = match.score * PERCENT;
    const sharedGenres = match.sharedGenres.slice(0, MAX_SHARED_GENRES);
    if (!named) {
        return {
            label: pseudonymFor(salt(), req.viewerId, match.target.userId, req.year),
            named: false,
            thumb: null,
            scorePct: roundTo(pct, PSEUDONYM_SCORE_STEP),
            sharedGenres,
            sharedTitles: [],
        };
    }
    const identity = identityOf(match.target.userId);
    const titleIds = match.sharedTitleIds.slice(0, MAX_SHARED_TITLES);
    const names = getTitleNames(titleIds);
    return {
        label: identity?.title || identity?.username || match.target.userId,
        named: true,
        thumb: identity?.thumb ?? null,
        scorePct: Math.round(pct),
        sharedGenres,
        sharedTitles: titleIds.map((id) => names.get(id)).filter((t): t is string => !!t),
    };
};

const unavailable = (consent: TasteConsent, reason?: TasteUnavailableReason, enabled = true): TasteResponse => ({
    enabled,
    available: false,
    ...(reason ? { reason } : {}),
    consent,
    matches: [],
});

export const getTasteMatches = (req: TasteRequest): TasteResponse => {
    const consent = getTasteConsent(req.viewerId);
    if (!getWrappedTasteEnabled()) return unavailable(consent, "disabled", false);

    const { profiles } = getTasteMatrix(req.year, req.serverIds, req.cacheKey);
    const viewer = profiles.find((p) => p.userId === req.viewerId);
    if (!viewer || viewer.plays < MIN_TASTE_PLAYS) return unavailable(consent, "not_enough_plays");
    if (consent === "excluded") return unavailable(consent);

    const consents = getAllTasteConsents();
    const pool = profiles.filter(
        (p) => p.userId !== req.viewerId && p.plays >= MIN_TASTE_PLAYS && consents.get(p.userId) !== "excluded",
    );
    // The floor guards the PSEUDONYMOUS rows: named rows the viewer can see would
    // otherwise let them identify the remaining nicknames by elimination.
    const shownNamed = (userId: string) => isNamed(consent) && isNamed(consents.get(userId));
    const pseudonymous = pool.filter((p) => !shownNamed(p.userId)).length;
    const candidates = pseudonymous >= MIN_TASTE_POOL ? pool : pool.filter((p) => shownNamed(p.userId));
    if (candidates.length === 0) return unavailable(consent, "pool_too_small");

    let salt: Buffer | null = null;
    const lazySalt = () => (salt ??= getOrCreatePseudonymSalt());
    const matches = rankTasteMatches(viewer, candidates).map((match) =>
        toRow(match, req, shownNamed(match.target.userId), lazySalt),
    );
    return { enabled: true, available: true, consent, matches };
};
