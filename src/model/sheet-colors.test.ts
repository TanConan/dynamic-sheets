import { describe, expect, it } from "vitest";

import { colorKeyProblem, customColors, darkColor, defaultColors, newColorKey, THEME_COLOR_KEYS, themeColors } from "@/model/sheet-colors";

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
