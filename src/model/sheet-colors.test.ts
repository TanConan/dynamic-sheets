import { describe, expect, it } from "vitest";

import {
  colorKeyProblem,
  contrastColorKey,
  customColors,
  darkColor,
  defaultColors,
  newColorKey,
  renderedHex,
  THEME_COLOR_KEYS,
  themeColors,
} from "@/model/sheet-colors";

describe("sheet colors", () => {
  it("seeds the theme colors and the standard colors", () => {
    const colors = defaultColors();
    expect(themeColors(colors).map((color) => color.key)).toEqual([...THEME_COLOR_KEYS]);
    expect(themeColors(colors).every((color) => color.dark === undefined)).toBe(true);
    const standard = customColors(colors);
    expect(standard.map((color) => color.key)).toContain("red");
    expect(standard.every((color) => color.dark === color.light)).toBe(true);
  });

  it("derives the dark value by inverting the lightness unless it is overridden", () => {
    expect(darkColor({ light: "#ffffff" })).toBe("oklch(from #ffffff calc(1 - l) c h)");
    expect(darkColor({ light: "#ffffff", dark: "#123456" })).toBe("#123456");
  });

  it("computes the rendered value of a color", () => {
    expect(renderedHex({ light: "#ffffff" }, false)).toBe("#ffffff");
    expect(renderedHex({ light: "#ffffff" }, true)).toBe("#000000");
    expect(renderedHex({ light: "#ffffff", dark: "#123456" }, true)).toBe("#123456");
  });

  it("picks paper or ink, whichever contrasts more with a fill", () => {
    expect(contrastColorKey("#4f46e5", "#ffffff", "#1e293b")).toBe("paper");
    expect(contrastColorKey("#eab308", "#ffffff", "#1e293b")).toBe("ink");
    expect(contrastColorKey("#eab308", "#1e293b", "#ffffff")).toBe("paper");
  });

  it("checks color keys", () => {
    const colors = defaultColors();
    expect(colorKeyProblem(colors, "")).toBe("required");
    expect(colorKeyProblem(colors, "2nd")).toBe("invalid");
    expect(colorKeyProblem(colors, "red")).toBe("taken");
    expect(colorKeyProblem(colors, "red", "red")).toBeUndefined();
    expect(colorKeyProblem(colors, "crimson", "red")).toBeUndefined();
  });

  it("suggests the first free key for a new color", () => {
    const colors = defaultColors();
    expect(newColorKey(colors)).toBe("color");
    expect(newColorKey([...colors, { key: "color", light: "#000000" }])).toBe("color_2");
  });
});
