import { describe, expect, it } from "vitest";

import { counterLabel, counterText, isCounterMarker } from "@/script/list-markers";

describe("list markers", () => {
  it("tells counters from glyphs", () => {
    expect(["1", "a", "A", "i", "I"].every(isCounterMarker)).toBe(true);
    expect(isCounterMarker("•")).toBe(false);
  });

  it("counts in numbers, letters and roman numerals", () => {
    expect(counterText("1", 12)).toBe("12");
    expect([1, 2, 26, 27, 28, 52, 53].map((count) => counterText("a", count))).toEqual(["a", "b", "z", "aa", "ab", "az", "ba"]);
    expect(counterText("A", 3)).toBe("C");
    expect([1, 4, 9, 14, 40, 1994].map((count) => counterText("i", count))).toEqual(["i", "iv", "ix", "xiv", "xl", "mcmxciv"]);
    expect(counterText("I", 12)).toBe("XII");
    expect(counterText("i", 0)).toBe("0");
  });

  it("draws counters with a period", () => {
    expect(counterLabel("1", 3)).toBe("3.");
    expect(counterLabel("a", 2)).toBe("b.");
  });
});
