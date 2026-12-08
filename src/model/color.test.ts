import { describe, expect, it } from "vitest";

import { contrastRatio, invertLightness, parseHexColor } from "@/model/color";

describe("parseHexColor", () => {
  it.each([
    ["#4F46E5", "#4f46e5"],
    ["4f46e5", "#4f46e5"],
    ["  #abc ", "#aabbcc"],
    ["fff", "#ffffff"],
  ])("normalizes %j", (input, expected) => {
    expect(parseHexColor(input)).toBe(expected);
  });

  it.each(["", "#12345", "#gggggg", "rgb(0 0 0)", "#4f46e5ff"])("rejects %j", (input) => {
    expect(parseHexColor(input)).toBeUndefined();
  });
});

describe("invertLightness", () => {
  it("swaps black and white", () => {
    expect(invertLightness("#ffffff")).toBe("#000000");
    expect(invertLightness("#000000")).toBe("#ffffff");
  });

  it("keeps a mid gray close to itself", () => {
    expect(invertLightness("#636363")).toMatch(/^#[67][0-9a-f]{5}$/);
  });
});

describe("contrastRatio", () => {
  it("measures the WCAG contrast in both orders", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrastRatio("#4f46e5", "#4f46e5")).toBe(1);
  });
});
