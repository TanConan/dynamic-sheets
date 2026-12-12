import { describe, expect, it } from "vitest";

import { gapNeighbors, lastAfterMove, reorderTarget, targetStart } from "@/composables/reorder-target";

const rows = [
  { top: 0, height: 40 },
  { top: 40, height: 40 },
  { top: 80, height: 40 },
];

describe("reorderTarget", () => {
  it("swaps once the dragged item covers half of its neighbor", () => {
    expect(reorderTarget(rows, 0, 19)).toBe(0);
    expect(reorderTarget(rows, 0, 21)).toBe(1);
    expect(reorderTarget(rows, 0, 61)).toBe(2);
    expect(reorderTarget(rows, 2, -21)).toBe(1);
    expect(reorderTarget(rows, 2, -61)).toBe(0);
  });

  it("swaps two items of the same height when one is dragged all the way past the other", () => {
    const pair = [
      { top: 0, height: 40 },
      { top: 48, height: 40 },
    ];
    expect(reorderTarget(pair, 0, 48)).toBe(1);
    expect(reorderTarget(pair, 1, -48)).toBe(0);
  });

  it("measures half of the neighbor, not of the dragged item", () => {
    const mixed = [
      { top: 0, height: 100 },
      { top: 100, height: 20 },
    ];
    expect(reorderTarget(mixed, 0, 9)).toBe(0);
    expect(reorderTarget(mixed, 0, 11)).toBe(1);
  });

  it("names the items on both sides of the gap the dragged item leaves or moves to", () => {
    expect(gapNeighbors(4, 1, 1)).toEqual({ before: 0, after: 2 });
    expect(gapNeighbors(4, 1, 3)).toEqual({ before: 3, after: undefined });
    expect(gapNeighbors(4, 2, 0)).toEqual({ before: undefined, after: 0 });
    expect(gapNeighbors(4, 0, 2)).toEqual({ before: 2, after: 3 });
  });

  it("finds where the dragged item would sit in the place it moves to", () => {
    const mixed = [
      { top: 0, height: 40 },
      { top: 40, height: 20 },
      { top: 60, height: 30 },
    ];
    expect(targetStart(mixed, 0, 2)).toBe(50);
    expect(targetStart(mixed, 2, 0)).toBe(0);
    expect(targetStart(mixed, 1, 1)).toBe(40);
  });

  it("names the item shown last while one is dragged", () => {
    expect(lastAfterMove(4, 3, 2)).toBe(2);
    expect(lastAfterMove(4, 1, 3)).toBe(1);
    expect(lastAfterMove(4, 1, 2)).toBe(3);
    expect(lastAfterMove(4, 3, 3)).toBe(3);
  });
});
