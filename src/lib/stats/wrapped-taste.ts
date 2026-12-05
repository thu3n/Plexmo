/**
 * Taste match math (pure). Score = 0.6 · genre cosine + 0.4 · title Jaccard,
 * both in [0, 1]. Genre vectors are qualified watch seconds per genre; title
 * sets are canonical title ids (an episode counts as its show). Ties break on
 * userId so the same data always yields the same order.
 */

export const GENRE_WEIGHT = 0.6;
export const TITLE_WEIGHT = 0.4;
export const MAX_TASTE_MATCHES = 3;

/** One user's year inside the effective scope. Records keep it JSON/cache friendly. */
export type TasteProfile = {
    userId: string;
    /** Qualified plays (same per-day dedupe as the Rewind totals). */
    plays: number;
    /** genre -> qualified seconds */
    genres: Record<string, number>;
    /** canonical title id -> qualified seconds */
    titles: Record<string, number>;
};

export type ScoredMatch = {
    target: TasteProfile;
    score: number;
    /** Genres both watched, strongest common share first. */
    sharedGenres: string[];
    /** Title ids both watched, most-watched-by-both first. */
    sharedTitleIds: string[];
};

const norm = (vector: Record<string, number>): number =>
    Math.sqrt(Object.values(vector).reduce((sum, v) => sum + v * v, 0));

export const genreCosine = (a: Record<string, number>, b: Record<string, number>): number => {
    const denominator = norm(a) * norm(b);
    if (denominator === 0) return 0;
    let dot = 0;
    for (const [genre, value] of Object.entries(a)) dot += value * (b[genre] ?? 0);
    return dot / denominator;
};

export const titleJaccard = (a: Record<string, number>, b: Record<string, number>): number => {
    const left = Object.keys(a);
    const right = Object.keys(b);
    if (left.length === 0 && right.length === 0) return 0;
    const intersection = left.filter((id) => id in b).length;
    return intersection / (left.length + right.length - intersection);
};

export const tasteScore = (a: TasteProfile, b: TasteProfile): number =>
    GENRE_WEIGHT * genreCosine(a.genres, b.genres) + TITLE_WEIGHT * titleJaccard(a.titles, b.titles);

const total = (vector: Record<string, number>): number => Object.values(vector).reduce((s, v) => s + v, 0);

const sharedGenres = (a: Record<string, number>, b: Record<string, number>): string[] => {
    const totalA = total(a) || 1;
    const totalB = total(b) || 1;
    return Object.keys(a)
        .filter((genre) => genre in b)
        .map((genre) => ({ genre, weight: Math.min(a[genre] / totalA, b[genre] / totalB) }))
        .sort((x, y) => y.weight - x.weight || x.genre.localeCompare(y.genre))
        .map((g) => g.genre);
};

const sharedTitleIds = (a: Record<string, number>, b: Record<string, number>): string[] =>
    Object.keys(a)
        .filter((id) => id in b)
        .sort((x, y) => Math.min(b[y], a[y]) - Math.min(b[x], a[x]) || x.localeCompare(y));

/** Best `limit` candidates for the viewer. Callers pass an already consent-filtered pool. */
export const rankTasteMatches = (
    viewer: TasteProfile,
    candidates: TasteProfile[],
    limit: number = MAX_TASTE_MATCHES,
): ScoredMatch[] =>
    candidates
        .filter((c) => c.userId !== viewer.userId)
        .map((target) => ({ target, score: tasteScore(viewer, target) }))
        .sort((x, y) => y.score - x.score || x.target.userId.localeCompare(y.target.userId))
        .slice(0, limit)
        .map(({ target, score }) => ({
            target,
            score,
            sharedGenres: sharedGenres(viewer.genres, target.genres),
            sharedTitleIds: sharedTitleIds(viewer.titles, target.titles),
        }));
