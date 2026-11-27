import { describe, expect, it } from "vitest";

import { parseHexColor } from "@/model/color";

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
