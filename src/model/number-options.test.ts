import { describe, expect, it } from "vitest";

import { clampToRange, numberOptions } from "@/model/number-options";

describe("numberOptions", () => {
  it("lists every value of small ranges", () => {
    expect(numberOptions({ min: 1, max: 5, step: 1 })).toEqual([1, 2, 3, 4, 5]);
    expect(numberOptions({ min: 0, max: 1, step: 0.1 })).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
  });

  it("stops at the last step that fits", () => {
    expect(numberOptions({ min: 0, max: 10, step: 4 })).toEqual([0, 4, 8]);
  });

  it("gives up on ranges with more than 1000 values", () => {
    expect(numberOptions({ min: 1, max: 1000, step: 1 })).toHaveLength(1000);
    expect(numberOptions({ min: 0, max: 1000, step: 1 })).toBeUndefined();
  });
});

describe("clampToRange", () => {
  it("keeps values inside the range", () => {
    expect(clampToRange(-3, { min: 0, max: 10, step: 1 })).toBe(0);
    expect(clampToRange(12, { min: 0, max: 10, step: 1 })).toBe(10);
    expect(clampToRange(4, { min: 0, max: 10, step: 1 })).toBe(4);
  });
});
