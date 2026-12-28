import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Replay } from "@/replay/types";
import { checkPerson, linkHash, parseLink, seal, since, unseal, type RoomLink } from "./rooms";

const replay: Replay = JSON.parse(readFileSync("public/sample.json", "utf8"));
const person = { name: "Inês", replay };
const link: RoomLink = { id: "a".repeat(22), key: "AAECAwQFBgcICQoLDA0ODw" };
const DAY = 86_400;

describe("the link", () => {
  it("carries the room and its key", () => {
    expect(parseLink(linkHash(link))).toEqual(link);
  });
  it.each(["", "#", "#nope", `#${"a".repeat(22)}`, `${linkHash(link)}x`])("turns away %j", (hash) => {
    expect(parseLink(hash)).toBeNull();
  });
});

describe("sealing", () => {
  it("comes back as it was, and only with the right link", async () => {
    const sealed = await seal(person, link);
    expect(await unseal(sealed.buffer, link)).toEqual(person);
    expect(await unseal(sealed.buffer, { ...link, key: "BAECAwQFBgcICQoLDA0ODw" })).toBeNull();
    expect(await unseal(sealed.buffer, { ...link, id: "b".repeat(22) })).toBeNull();
  });

  it("shows nothing, and never looks the same twice", async () => {
    const [a, b] = await Promise.all([seal(person, link), seal(person, link)]);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
    for (const word of ["Inês", "Lisbon", "points"]) expect(Buffer.from(a).includes(word)).toBe(false);
  });

  it("notices changes, and copes with rubbish", async () => {
    const sealed = await seal(person, link);
    sealed[500] ^= 1;
    expect(await unseal(sealed.buffer, link)).toBeNull();
    expect(await unseal(new ArrayBuffer(0), link)).toBeNull();
  });
});

describe("what comes out of a room", () => {
  const broken = (change: Partial<Replay>) => checkPerson({ name: "x", replay: { ...replay, ...change } });

  it("accepts real maps", () => {
    expect(checkPerson(person)).toEqual(person);
  });

  it("turns away anything the player couldn't draw", () => {
    expect(checkPerson(null)).toBeNull();
    expect(checkPerson({ name: "x".repeat(21), replay })).toBeNull();
    expect(checkPerson({ name: " ", replay })).toBeNull();
    expect(checkPerson({ name: "x" })).toBeNull();
    expect(broken({ end: 1e15 })).toBeNull();
    expect(broken({ points: [] })).toBeNull();
    expect(broken({ points: [[0, 91, 0, -1]] })).toBeNull();
    expect(broken({ points: [[9, 1, 1, -1], [3, 1, 1, -1]] })).toBeNull();
    expect(broken({ points: [[0, 1, 1, 99]] })).toBeNull();
    expect(broken({ stays: [[0, 1, 1e6]] })).toBeNull();
    expect(broken({ cities: [{} as never] })).toBeNull();
    expect(broken({ zones: "no" as never })).toBeNull();
  });
});

describe("keeping only the latest part", () => {
  const from = replay.end - 60 * DAY;
  const cut = since(replay, from);

  it("is a sound map of its own, ending at the same moment", () => {
    expect(checkPerson({ name: "x", replay: cut })).not.toBeNull();
    expect(cut.start + cut.end).toBe(replay.start + replay.end);
    expect(cut.points[0][0]).toBeGreaterThanOrEqual(0);
    expect(cut.points).toHaveLength(replay.points.filter(([t]) => t >= from).length);
  });

  it("points at the same places and cities", () => {
    const names = (r: Replay, after: number) => r.stays.filter((s) => s[1] > after).map((s) => {
      const [lat, lng, city] = r.places[s[2]];
      return [lat, lng, r.cities[city]?.name];
    });
    expect(names(cut, 0)).toEqual(names(replay, from));
  });

  it("leaves out where they only were before", () => {
    expect(cut.places.length).toBeLessThan(replay.places.length);
    expect(cut.places).toHaveLength(new Set(cut.stays.map((s) => s[2])).size);
  });
});
