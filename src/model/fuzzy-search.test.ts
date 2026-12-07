import { describe, expect, it } from "vitest";

import { fuzzySearch, indexSpans } from "@/model/fuzzy-search";

const NAMES = ["bar_in_ammo", "bar_hp", "gold", "hp", "level"];

function names(query: string) {
  return fuzzySearch(NAMES, query, (name) => name).map((match) => match.item);
}

describe("fuzzy search", () => {
  it("returns every item in its order for an empty or blank query", () => {
    expect(names("")).toEqual(NAMES);
    expect(names("   ")).toEqual(NAMES);
    expect(fuzzySearch(NAMES, "", (name) => name).every((match) => match.highlights.length === 0)).toBe(true);
  });

  it("matches the letters of the query in order, also across word parts", () => {
    expect(names("bia")).toEqual(["bar_in_ammo"]);
    expect(names("xyz")).toEqual([]);
  });

  it("puts the best match first", () => {
    expect(names("hp")[0]).toBe("hp");
    expect(names("hp")).toContain("bar_hp");
  });

  it("also finds items by the start of a tag, an exact tag first", () => {
    const icons = [
      { key: "chevron_up", tags: ["up"] },
      { key: "question", tags: ["help", "unknown"] },
      { key: "heart", tags: ["health", "life", "hp"] },
      { key: "sword", tags: ["weapon", "attack"] },
    ];
    const search = (query: string) =>
      fuzzySearch(
        icons,
        query,
        (icon) => icon.key,
        (icon) => icon.tags,
      );
    expect(search("hp").map((match) => match.item.key)).toEqual(["heart", "chevron_up"]);
    expect(search("hp")[0]?.highlights).toEqual([]);
    expect(search("weap").map((match) => match.item.key)).toEqual(["sword"]);
    expect(search("swo")[0]?.highlights).toEqual([{ start: 0, end: 3 }]);
  });

  it("ignores case", () => {
    expect(names("GOLD")).toEqual(["gold"]);
  });

  it("returns the matched letters as highlight spans", () => {
    const [match] = fuzzySearch(NAMES, "lev", (name) => name);
    expect(match?.highlights).toEqual([{ start: 0, end: 3 }]);
  });

  it("joins consecutive indexes into spans", () => {
    expect(indexSpans([4, 0, 1, 2, 7])).toEqual([
      { start: 0, end: 3 },
      { start: 4, end: 5 },
      { start: 7, end: 8 },
    ]);
  });
});
