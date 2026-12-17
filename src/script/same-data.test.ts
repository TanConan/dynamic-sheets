import { describe, expect, it } from "vitest";

import { sameData } from "@/script/same-data";

describe("sameData", () => {
  it("compares objects structurally, regardless of key order", () => {
    expect(sameData({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(sameData({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameData([1], { 0: 1 })).toBe(false);
  });

  it("ignores properties that are undefined", () => {
    expect(sameData({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameData([undefined], [])).toBe(false);
  });

  it("compares maps by their entries", () => {
    expect(sameData(new Map([["a", { b: 1 }]]), new Map([["a", { b: 1 }]]))).toBe(true);
    expect(sameData(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false);
    expect(sameData(new Map([["a", 1]]), { a: 1 })).toBe(false);
    expect(sameData(new Map(), new Map([["a", 1]]))).toBe(false);
  });
});
