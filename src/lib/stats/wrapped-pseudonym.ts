import { createHmac } from "node:crypto";

/**
 * Taste-match pseudonyms (pure). HMAC-SHA256(salt, viewer|target|year) picks
 * an adjective and a film-themed noun, so the label for one person is stable
 * for a viewer within a year but differs between viewers — two viewers cannot
 * compare notes to pin a pseudonym on someone.
 *
 * Word lists are curated to be inoffensive and say nothing about gender,
 * body, ethnicity or age. Changing them renames every pseudonym.
 */

export const PSEUDONYM_ADJECTIVES = [
    "Amber", "Bright", "Brave", "Calm", "Clever", "Cosmic", "Crimson", "Curious",
    "Daring", "Breezy", "Electric", "Emerald", "Fearless", "Gentle", "Golden", "Hidden",
    "Jolly", "Lucky", "Lunar", "Merry", "Midnight", "Lively", "Mystic", "Neon",
    "Noble", "Polished", "Quiet", "Radiant", "Restless", "Scarlet", "Silver", "Sunny",
    "Sparkling", "Starlit", "Stellar", "Swift", "Velvet", "Vivid", "Wandering", "Witty",
] as const;

export const PSEUDONYM_NOUNS = [
    "Auteur", "Ballad", "Blockbuster", "Cameo", "Cinephile", "Clapperboard", "Closeup", "Cliffhanger",
    "Credits", "Cutaway", "Dolly", "Encore", "Epilogue", "Fadeout", "Feature", "Finale",
    "Flashback", "Frame", "Gaffer", "Marquee", "Matinee", "Montage", "Narrator", "Premiere",
    "Projector", "Prologue", "Popcorn", "Reel", "Remake", "Screenplay", "Sequel", "Soundtrack",
    "Spotlight", "Storyboard", "Teaser", "Trailer", "Twist", "Voiceover", "Widescreen", "Director",
] as const;

const SEPARATOR = "|";
const ADJECTIVE_OFFSET = 0;
const NOUN_OFFSET = 4;

export const pseudonymFor = (salt: Buffer, viewerId: string, targetId: string, year: number): string => {
    const digest = createHmac("sha256", salt).update([viewerId, targetId, String(year)].join(SEPARATOR)).digest();
    const adjective = PSEUDONYM_ADJECTIVES[digest.readUInt32BE(ADJECTIVE_OFFSET) % PSEUDONYM_ADJECTIVES.length];
    const noun = PSEUDONYM_NOUNS[digest.readUInt32BE(NOUN_OFFSET) % PSEUDONYM_NOUNS.length];
    return `${adjective} ${noun}`;
};
