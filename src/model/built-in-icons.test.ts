import { describe, expect, it } from "vitest";

import { BUILT_IN_ICONS, ICON_CATEGORIES, isBuiltInIconKey } from "@/model/built-in-icons";
import { isValidIdentifier } from "@/script/identifiers";

describe("built-in icons", () => {
  it("have unique snake_case keys", () => {
    const keys = BUILT_IN_ICONS.map((icon) => icon.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((key) => isValidIdentifier(key) && /^[a-z0-9_]+$/.test(key))).toBe(true);
  });

  it("are SVG markup", () => {
    expect(BUILT_IN_ICONS.every((icon) => icon.svg.startsWith("<svg") && icon.svg.endsWith("</svg>"))).toBe(true);
  });

  it("are listed in category order", () => {
    const order = BUILT_IN_ICONS.map((icon) => ICON_CATEGORIES.indexOf(icon.category));
    expect(order).toEqual(order.toSorted((a, b) => a - b));
  });

  it("knows its keys", () => {
    expect(isBuiltInIconKey("heart")).toBe(true);
    expect(isBuiltInIconKey("my_icon")).toBe(false);
  });
});
