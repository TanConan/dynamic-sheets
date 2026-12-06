import { describe, expect, it } from "vitest";

import { literalValueOf, parseMapLiteral, withMapEntry } from "@/script/map-literal";
import { referenceValue } from "@/script/values";

describe("map literals", () => {
  it("reads the entries of an empty field or a map literal, nothing else", () => {
    expect(parseMapLiteral("  ")?.size).toBe(0);
    expect([...(parseMapLiteral('{fontSize: 12, color: #color.red, fontWeight: bold ? "bold" : "regular"}')?.keys() ?? [])]).toEqual([
      "fontSize",
      "color",
      "fontWeight",
    ]);
    expect(parseMapLiteral("base_style")).toBeUndefined();
    expect(parseMapLiteral("{fontSize: }")).toBeUndefined();
  });

  it("gives the value of literal entries only", () => {
    const entries = parseMapLiteral('{fontSize: -2, color: #color.red, fontWeight: "bold", textAlign: align}');
    expect(literalValueOf(entries?.get("fontSize"))).toBe(-2);
    expect(literalValueOf(entries?.get("color"))).toEqual(referenceValue("color", "red"));
    expect(literalValueOf(entries?.get("fontWeight"))).toBe("bold");
    expect(literalValueOf(entries?.get("textAlign"))).toBeUndefined();
  });

  it("sets, replaces and removes entries and keeps the others as written", () => {
    expect(withMapEntry("", "fontSize", 12)).toBe("{fontSize: 12}");
    expect(withMapEntry("{fontSize: 12, color: hp > 3 ? #color.red : #color.blue}", "fontSize", 14)).toBe(
      "{fontSize: 14, color: hp > 3 ? #color.red : #color.blue}",
    );
    expect(withMapEntry("{fontSize: 12}", "color", referenceValue("color", "red"))).toBe("{fontSize: 12, color: #color.red}");
    expect(withMapEntry('{fontSize: 12, fontWeight: "bold"}', "fontSize", undefined)).toBe('{fontWeight: "bold"}');
    expect(withMapEntry("{fontSize: 12}", "fontSize", undefined)).toBe("");
  });
});
