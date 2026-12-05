// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
    const { createTestDb } = await import("@/test/db-helper");
    return { db: createTestDb() };
});

const plexFetchMock = vi.fn();
vi.mock("@/lib/plex/plex-client", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/plex/plex-client")>();
    return { ...actual, plexFetch: (...args: unknown[]) => plexFetchMock(...args) };
});

import { db } from "@/lib/db";
import { parser } from "@/lib/plex/plex-client";
import { syncServerLibraries } from "@/lib/library/library-sync";
import {
    MAX_ACTORS, MAX_DIRECTORS, MAX_PERSON_NAME_LENGTH, parsePlexPeople, replaceItemPeople,
} from "@/lib/library/library-people";

const SERVER = { id: "srv-a", name: "Alpha", baseUrl: "http://alpha.local:32400", token: "token-a" };
const SECTIONS = { MediaContainer: { Directory: [{ key: "1", title: "Movies", type: "movie" }] } };
const PHOTO = "https://metadata-static.plex.tv/people/5d776825880197001ec955e5.jpg";

/** Section listing as PMS sends it: only the first few credits, no ids, character names or photos. */
const LISTING_XML = `<MediaContainer size="1" totalSize="1" librarySectionID="1">
<Video ratingKey="1234" key="/library/metadata/1234" guid="plex://movie/5d776b59ad5437001f79c6f8" type="movie"
  title="Dune" year="2021" thumb="/library/metadata/1234/thumb/1700000000" duration="9360000"
  addedAt="1640000000" updatedAt="1700000000">
<Media id="1" duration="9360000"><Part id="1" size="12345"/></Media>
<Genre tag="Science Fiction"/><Country tag="United States of America"/>
<Director tag="Denis Villeneuve"/><Writer tag="Jon Spaihts"/>
<Role tag="Timoth&#233;e Chalamet"/><Role tag="Rebecca Ferguson"/><Role tag="Oscar Isaac"/>
</Video></MediaContainer>`;

/** /library/metadata/{key}: full credits with tag ids, tagKeys, characters and photos. */
const METADATA_XML = `<MediaContainer size="1"><Video ratingKey="1234" type="movie" title="Dune" updatedAt="1700000000">
<Director id="51" filter="director=51" tag="Denis Villeneuve" tagKey="5d776826880197001ec96d91" thumb="${PHOTO}"/>
<Role id="10" filter="actor=10" tag="Timoth&#233;e Chalamet" tagKey="5d776825880197001ec955e5" role="Paul Atreides" thumb="${PHOTO}"/>
<Role id="11" filter="actor=11" tag="Zendaya" role="Chani" thumb="http://evil.example/z.jpg"/>
<Role id="12" filter="actor=12" tag="Javier Bardem" role="Stilgar" thumb="/library/metadata/1234/person.jpg"/>
</Video></MediaContainer>`;

const peopleOf = (ratingKey: string) =>
    db.prepare(
        "SELECT kind, name, character, thumb, ordinal, source FROM library_item_people WHERE serverId = 'srv-a' AND ratingKey = ? ORDER BY kind, ordinal"
    ).all(ratingKey);

const serve = (xml: string) => {
    const container = parser.parse(xml);
    plexFetchMock.mockImplementation(async (path: string) => (path === "/library/sections" ? SECTIONS : container));
};

beforeEach(() => {
    plexFetchMock.mockReset();
    let clock = Date.UTC(2026, 6, 20);
    vi.spyOn(Date, "now").mockImplementation(() => (clock += 1000));
    for (const t of ["library_items", "library_sections", "library_item_genres", "library_item_people", "media_items", "media_sources"]) {
        db.prepare(`DELETE FROM ${t}`).run();
    }
});

describe("parsePlexPeople", () => {
    it("reads listing tags (single and repeated) and decodes entities", () => {
        const item = parser.parse(LISTING_XML).MediaContainer.Video;
        const people = parsePlexPeople(item);
        expect(people.map((p) => [p.kind, p.name, p.ordinal])).toEqual([
            ["director", "Denis Villeneuve", 0],
            ["actor", "Timothée Chalamet", 0],
            ["actor", "Rebecca Ferguson", 1],
            ["actor", "Oscar Isaac", 2],
        ]);
        expect(people[0]).toMatchObject({ personKey: "name:denis villeneuve", character: null, thumb: null });
    });

    it("prefers tagKey, then id, for the person key and keeps only allow-listed photos", () => {
        const people = parsePlexPeople(parser.parse(METADATA_XML).MediaContainer.Video);
        const byName = new Map(people.map((p) => [p.name, p]));
        expect(byName.get("Timothée Chalamet")).toMatchObject({
            personKey: "tk:5d776825880197001ec955e5", character: "Paul Atreides", thumb: PHOTO,
        });
        expect(byName.get("Zendaya")).toMatchObject({ personKey: "id:11", thumb: null });
        expect(byName.get("Javier Bardem")?.thumb).toBeNull();
    });

    it("caps directors and actors, skips bad names and duplicates", () => {
        const many = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => ({ tag: `${prefix} ${i}` }));
        const people = parsePlexPeople({
            Director: [...many(MAX_DIRECTORS + 2, "Dir"), { tag: "Dir 0" }],
            Role: [{ tag: "" }, { tag: "x".repeat(MAX_PERSON_NAME_LENGTH + 1) }, { tag: { nested: 1 } }, null, ...many(MAX_ACTORS + 5, "Act")],
        });
        expect(people.filter((p) => p.kind === "director")).toHaveLength(MAX_DIRECTORS);
        const actors = people.filter((p) => p.kind === "actor");
        expect(actors).toHaveLength(MAX_ACTORS);
        expect(actors[0]).toMatchObject({ name: "Act 0", ordinal: 0 });
        expect(parsePlexPeople(null)).toEqual([]);
        expect(parsePlexPeople("Role")).toEqual([]);
    });
});

describe("library sync people + plexUpdatedAt", () => {
    it("stores listing credits and Plex's updatedAt in ms", async () => {
        serve(LISTING_XML);
        await syncServerLibraries(SERVER);
        expect(db.prepare("SELECT plexUpdatedAt FROM library_items WHERE ratingKey = '1234'").get()).toEqual({ plexUpdatedAt: 1_700_000_000_000 });
        expect(peopleOf("1234")).toHaveLength(4);
        expect(peopleOf("1234").every((p) => (p as { source: string }).source === "listing")).toBe(true);
    });

    it("never lets a listing pass overwrite metadata credits", async () => {
        serve(LISTING_XML);
        await syncServerLibraries(SERVER);
        replaceItemPeople("srv-a", "1234", parsePlexPeople(parser.parse(METADATA_XML).MediaContainer.Video), "metadata");
        await syncServerLibraries(SERVER);
        const rows = peopleOf("1234") as { name: string; source: string }[];
        expect(rows.map((r) => r.source)).toEqual(["metadata", "metadata", "metadata", "metadata"]);
        expect(rows.map((r) => r.name)).toContain("Zendaya");
    });

    it("prunes credits of items that vanished from Plex", async () => {
        serve(LISTING_XML);
        await syncServerLibraries(SERVER);
        serve(`<MediaContainer size="0" totalSize="0"></MediaContainer>`);
        await syncServerLibraries(SERVER);
        expect(peopleOf("1234")).toEqual([]);
    });
});
