import { describe, expect, it } from "vitest";

import { normalizeNumber } from "@/components/ui/number-constraints";

describe("number field constraints", () => {
  it("clamps to the range", () => {
    expect(normalizeNumber(0.0000000001, { min: 1, max: 50, step: 0.5 })).toBe(1);
    expect(normalizeNumber(1e9, { min: 1, max: 50, step: 0.5 })).toBe(50);
  });

  it("rounds to the step, counted from the minimum", () => {
    expect(normalizeNumber(5.123456, { min: 1, max: 50, step: 0.5 })).toBe(5);
    expect(normalizeNumber(210.04, { min: 20, max: 2000, step: 0.1 })).toBe(210);
    expect(normalizeNumber(0.3, { step: 0.1 })).toBe(0.3);
    expect(normalizeNumber(2.6, { min: 1, max: 10 })).toBe(3);
  });

  it("keeps values that already fit", () => {
    expect(normalizeNumber(12.5, { min: 4, max: 96, step: 0.5 })).toBe(12.5);
    expect(normalizeNumber(-3, {})).toBe(-3);
  });
});
