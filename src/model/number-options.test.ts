import { describe, expect, it } from "vitest";

import { normalizeNumber, numberOptions, rangeFraction, rangeValueAt } from "@/model/number-options";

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

describe("rangeFraction", () => {
  it("is the position of the value within the range, limited to empty and full", () => {
    expect(rangeFraction(5, { min: 0, max: 20, step: 1 })).toBe(0.25);
    expect(rangeFraction(-3, { min: -10, max: 10, step: 1 })).toBeCloseTo(0.35);
    expect(rangeFraction(-1, { min: 0, max: 20, step: 1 })).toBe(0);
    expect(rangeFraction(25, { min: 0, max: 20, step: 1 })).toBe(1);
  });

  it("is full or empty for a range without width", () => {
    expect(rangeFraction(3, { min: 3, max: 3, step: 1 })).toBe(1);
    expect(rangeFraction(2, { min: 3, max: 3, step: 1 })).toBe(0);
  });
});

describe("rangeValueAt", () => {
  it("snaps a position to the nearest step, counted from the minimum", () => {
    expect(rangeValueAt(0.26, { min: 0, max: 20, step: 1 })).toBe(5);
    expect(rangeValueAt(0.5, { min: 1, max: 5, step: 0.5 })).toBe(3);
    expect(rangeValueAt(0.33, { min: 0, max: 1, step: 0.1 })).toBe(0.3);
  });

  it("stays within the range and on its last step", () => {
    expect(rangeValueAt(-0.5, { min: 2, max: 10, step: 2 })).toBe(2);
    expect(rangeValueAt(1.5, { min: 2, max: 10, step: 2 })).toBe(10);
    expect(rangeValueAt(1, { min: 0, max: 10, step: 4 })).toBe(8);
    expect(rangeValueAt(1, { min: 3, max: 3, step: 1 })).toBe(3);
  });
});

describe("normalizeNumber", () => {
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
