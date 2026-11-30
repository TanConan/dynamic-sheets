import { describe, expect, it } from "vitest";

import { clampDelta, clampRect, findFreeSpot, gridSize, rectContains, resizeRect } from "@/model/layout";

describe("gridSize", () => {
  it("fits whole cells into the page", () => {
    expect(gridSize({ width: 210, height: 297 }, { cellSize: 5 })).toEqual({ columns: 42, rows: 59 });
    expect(gridSize({ width: 215.9, height: 279.4 }, { cellSize: 5 })).toEqual({ columns: 43, rows: 55 });
  });

  it("is robust against floating point division", () => {
    expect(gridSize({ width: 0.9, height: 0.3 }, { cellSize: 0.3 })).toEqual({ columns: 3, rows: 1 });
  });

  it("always has at least one cell", () => {
    expect(gridSize({ width: 2, height: 2 }, { cellSize: 5 })).toEqual({ columns: 1, rows: 1 });
  });
});

describe("clampRect", () => {
  const size = { columns: 10, rows: 8 };

  it("keeps rects inside the grid", () => {
    expect(clampRect({ x: 8, y: -2, w: 4, h: 3 }, size)).toEqual({ x: 6, y: 0, w: 4, h: 3 });
  });

  it("shrinks rects larger than the grid and rounds to whole cells", () => {
    expect(clampRect({ x: 1.4, y: 0, w: 20, h: 0 }, size)).toEqual({ x: 0, y: 0, w: 10, h: 1 });
  });
});

describe("clampDelta", () => {
  const size = { columns: 10, rows: 8 };

  it("limits a group move so every rect stays inside", () => {
    const rects = [
      { x: 1, y: 1, w: 2, h: 2 },
      { x: 6, y: 4, w: 2, h: 2 },
    ];
    expect(clampDelta(rects, { x: 5, y: -3 }, size)).toEqual({ x: 2, y: -1 });
  });
});

describe("resizeRect", () => {
  const size = { columns: 10, rows: 8 };
  const rect = { x: 2, y: 2, w: 4, h: 3 };

  it("moves only the dragged edges", () => {
    expect(resizeRect(rect, "se", { x: 2, y: 1 }, size)).toEqual({ x: 2, y: 2, w: 6, h: 4 });
    expect(resizeRect(rect, "nw", { x: -1, y: 1 }, size)).toEqual({ x: 1, y: 3, w: 5, h: 2 });
    expect(resizeRect(rect, "e", { x: 1, y: 5 }, size)).toEqual({ x: 2, y: 2, w: 5, h: 3 });
  });

  it("keeps at least one cell and stays inside the grid", () => {
    expect(resizeRect(rect, "w", { x: 10, y: 0 }, size)).toEqual({ x: 5, y: 2, w: 1, h: 3 });
    expect(resizeRect(rect, "s", { x: 0, y: 20 }, size)).toEqual({ x: 2, y: 2, w: 4, h: 6 });
    expect(resizeRect(rect, "n", { x: 0, y: -5 }, size)).toEqual({ x: 2, y: 0, w: 4, h: 5 });
  });
});

describe("rectContains", () => {
  it("is true only when the inner rect lies completely inside", () => {
    const area = { x: 2, y: 2, w: 10, h: 10 };
    expect(rectContains(area, { x: 2, y: 2, w: 10, h: 10 })).toBe(true);
    expect(rectContains(area, { x: 5, y: 5, w: 2, h: 2 })).toBe(true);
    expect(rectContains(area, { x: 1, y: 5, w: 2, h: 2 })).toBe(false);
    expect(rectContains(area, { x: 10, y: 5, w: 3, h: 2 })).toBe(false);
  });
});

describe("findFreeSpot", () => {
  const area = { x: 0, y: 0, w: 6, h: 4 };

  it("finds the first spot in reading order that does not overlap", () => {
    const occupied = [{ x: 0, y: 0, w: 3, h: 2 }];
    expect(findFreeSpot({ w: 3, h: 2 }, occupied, area)).toEqual({ x: 3, y: 0 });
    expect(findFreeSpot({ w: 4, h: 2 }, occupied, area)).toEqual({ x: 0, y: 2 });
  });

  it("gives up when nothing fits into the area", () => {
    expect(findFreeSpot({ w: 7, h: 1 }, [], area)).toBeUndefined();
  });
});
