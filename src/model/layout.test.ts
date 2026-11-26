import { describe, expect, it } from "vitest";

import { clampDelta, clampRect, gridSize } from "@/model/layout";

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
