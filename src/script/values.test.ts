import { describe, expect, it } from "vitest";

import { formatValue, sourceLiteral, typeOf, valuesEqual, type Value } from "@/script/values";

const sizes = new Map<string, Value>([
  ["s", 'say "hi"'],
  ["two words", 1.256],
  ["nested", new Map([["ok", true]])],
]);

describe("values", () => {
  it("names the type of maps", () => {
    expect(typeOf(sizes)).toBe("map");
    expect(typeOf("a")).toBe("string");
  });

  it("formats maps like their literal, with rounded numbers", () => {
    expect(formatValue(sizes)).toBe('{s: "say \\"hi\\"", "two words": 1.26, nested: {ok: true}}');
    expect(formatValue(new Map())).toBe("{}");
  });

  it("writes values back as script literals", () => {
    expect(sourceLiteral(true)).toBe("true");
    expect(sourceLiteral(-2.5)).toBe("-2.5");
    expect(sourceLiteral('say "hi"\\\n')).toBe('"say \\"hi\\"\\\\\\n"');
    expect(sourceLiteral(sizes)).toBe('{s: "say \\"hi\\"", "two words": 1.256, nested: {ok: true}}');
  });

  it("compares maps structurally", () => {
    expect(valuesEqual(sizes, new Map<string, Value>([...sizes].toReversed()))).toBe(true);
    expect(valuesEqual(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false);
    expect(valuesEqual(new Map([["a", 1]]), new Map([["b", 1]]))).toBe(false);
    expect(valuesEqual(1, 1)).toBe(true);
    expect(valuesEqual(1, "1")).toBe(false);
  });
});
