import { describe, expect, it } from "vitest";

import {
  concatenate,
  formatValue,
  presentedPart,
  referenceValue,
  sourceLiteral,
  stringParts,
  trimParts,
  typeOf,
  valuesEqual,
  type Value,
} from "@/script/values";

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

  it("keeps references in concatenated strings", () => {
    const red = referenceValue("color", "red");
    const labeled = concatenate(red, ' say "hi"');
    expect(typeOf(labeled)).toBe("string");
    expect(stringParts(labeled)).toEqual([red, ' say "hi"']);
    expect(formatValue(labeled)).toBe('#color.red say "hi"');
    expect(sourceLiteral(labeled)).toBe('#color.red + " say \\"hi\\""');
    expect(formatValue(new Map([["r", labeled]]))).toBe('{r: #color.red + " say \\"hi\\""}');
    expect(concatenate("a", 1)).toBe("a1");
    expect(stringParts(2.5)).toEqual(["2.5"]);
  });

  it("joins and compares text with markup part by part", () => {
    const bold = { parts: [presentedPart({ content: ["Hi"], style: { fontWeight: "bold" } })] };
    const joined = concatenate(bold, "!");
    expect(stringParts(joined)).toEqual([{ content: ["Hi"], style: { fontWeight: "bold" } }, "!"]);
    expect(formatValue(joined)).toBe("Hi!");
    expect(valuesEqual(joined, concatenate(bold, "!"))).toBe(true);
    expect(valuesEqual(joined, "Hi!")).toBe(false);
    expect(valuesEqual(bold, { parts: [presentedPart({ content: ["Hi"], style: { fontWeight: "regular" } })] })).toBe(false);
  });

  it("writes a read-only control as its value in plain text", () => {
    const checkbox = presentedPart({ content: [], control: { name: "done", kind: "checkbox", checked: true, display: "square" } });
    expect(formatValue({ parts: ["Done: ", checkbox] })).toBe("Done: true");
  });

  it("writes list items with their markers and blocks on lines of their own in plain text", () => {
    const item = (text: string, marker: string) => presentedPart({ content: [text], style: { block: true, marker, indent: 1 } });
    expect(formatValue({ parts: ["Gear", item("Dagger", "•"), "\n", item("Rope", "•")] })).toBe("Gear\n• Dagger\n• Rope");
    expect(formatValue({ parts: [item("Draw", "1"), "\n", item("Play", "1"), "\n\nDone"] })).toBe("1. Draw\n2. Play\n\nDone");
    expect(formatValue({ parts: ["See ", referenceValue("table", "spells"), " below"] })).toBe("See \n#table.spells\n below");
  });

  it("compares maps structurally", () => {
    expect(valuesEqual(sizes, new Map<string, Value>([...sizes].toReversed()))).toBe(true);
    expect(valuesEqual(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false);
    expect(valuesEqual(new Map([["a", 1]]), new Map([["b", 1]]))).toBe(false);
    expect(valuesEqual(1, 1)).toBe(true);
    expect(valuesEqual(1, "1")).toBe(false);
  });
});

describe("trimParts", () => {
  it("trims the text at both ends and keeps references", () => {
    const heart = referenceValue("icon", "heart");
    expect(trimParts(["  ", heart, " Heal 4 "])).toEqual([heart, " Heal 4"]);
    expect(trimParts([" Take 3 damage\n"])).toEqual(["Take 3 damage"]);
    expect(trimParts([" ", ""])).toEqual([]);
  });
});
