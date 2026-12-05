import { db } from "../db";
import { isAllowedExternalImageUrl } from "../avatar";
import { decodePlexString, toArray } from "../plex/plex-client";

/**
 * Directors and actors per library item (migration v24). Two sources: the
 * section listing (`/library/sections/{key}/all`), where Plex includes only
 * the first few `<Director>`/`<Role>` tags, and `/library/metadata/{key}`
 * (people-enrich.ts), which carries the full credits with character names
 * and photos. Metadata rows are authoritative: a later listing pass never
 * overwrites them. XML from Plex is untrusted — names are length-checked,
 * per-item counts are capped and only allow-listed photo URLs are kept.
 */

export const MAX_DIRECTORS = 3;
export const MAX_ACTORS = 15;
export const MAX_PERSON_NAME_LENGTH = 128;

export type PersonKind = "director" | "actor";
export type PeopleSource = "listing" | "metadata";
export type PersonTag = {
    kind: PersonKind;
    personKey: string;
    name: string;
    character: string | null;
    thumb: string | null;
    ordinal: number;
};

type RawTag = { tag?: unknown; tagKey?: unknown; id?: unknown; role?: unknown; thumb?: unknown };

const cleanText = (value: unknown): string | null => {
    if (typeof value !== "string" && typeof value !== "number") return null;
    const text = decodePlexString(String(value)).trim();
    return text && text.length <= MAX_PERSON_NAME_LENGTH ? text : null;
};

/**
 * Stable key within one server: Plex's global tagKey when present (newer
 * PMS), else its per-server tag id, else the lower-cased name.
 */
const personKeyOf = (raw: RawTag, name: string): string => {
    const tagKey = cleanText(raw.tagKey);
    if (tagKey) return `tk:${tagKey}`;
    const id = cleanText(raw.id);
    if (id) return `id:${id}`;
    return `name:${name.toLowerCase()}`;
};

const parseKind = (raw: unknown, kind: PersonKind, cap: number): PersonTag[] => {
    const people: PersonTag[] = [];
    const seen = new Set<string>();
    for (const entry of toArray(raw as RawTag | RawTag[] | undefined)) {
        if (!entry || typeof entry !== "object") continue;
        const name = cleanText(entry.tag);
        if (!name) continue;
        const personKey = personKeyOf(entry, name);
        if (seen.has(personKey)) continue;
        seen.add(personKey);
        const thumb = typeof entry.thumb === "string" && isAllowedExternalImageUrl(entry.thumb) ? entry.thumb : null;
        people.push({
            kind,
            personKey,
            name,
            character: kind === "actor" ? cleanText(entry.role) : null,
            thumb,
            ordinal: people.length,
        });
        if (people.length >= cap) break;
    }
    return people;
};

/** Extract capped, validated directors + actors from a parsed Plex metadata item. */
export const parsePlexPeople = (item: unknown): PersonTag[] => {
    if (!item || typeof item !== "object") return [];
    const { Director, Role } = item as { Director?: unknown; Role?: unknown };
    return [...parseKind(Director, "director", MAX_DIRECTORS), ...parseKind(Role, "actor", MAX_ACTORS)];
};

const hasMetadataRows = db.prepare(
    "SELECT 1 FROM library_item_people WHERE serverId = ? AND ratingKey = ? AND source = 'metadata' LIMIT 1"
);
const deleteItemPeople = db.prepare("DELETE FROM library_item_people WHERE serverId = ? AND ratingKey = ?");
const insertPerson = db.prepare(`
  INSERT OR IGNORE INTO library_item_people (serverId, ratingKey, kind, personKey, name, character, thumb, ordinal, source)
  VALUES (@serverId, @ratingKey, @kind, @personKey, @name, @character, @thumb, @ordinal, @source)
`);
const deleteOrphanPeople = db.prepare(`
  DELETE FROM library_item_people
  WHERE serverId = ? AND NOT EXISTS (
    SELECT 1 FROM library_items li
    WHERE li.serverId = library_item_people.serverId AND li.ratingKey = library_item_people.ratingKey
  )
`);

/**
 * Replace one item's people. A listing pass leaves metadata-sourced rows
 * alone; a metadata pass replaces everything. Run inside the caller's
 * transaction so an item never sits half-updated.
 */
export const replaceItemPeople = (serverId: string, ratingKey: string, people: PersonTag[], source: PeopleSource): void => {
    if (source === "listing" && hasMetadataRows.get(serverId, ratingKey)) return;
    deleteItemPeople.run(serverId, ratingKey);
    for (const person of people) insertPerson.run({ serverId, ratingKey, ...person, source });
};

/** Drop people whose library item vanished (run after the vanished-item sweep). */
export const pruneOrphanPeople = (serverId: string): void => {
    deleteOrphanPeople.run(serverId);
};
