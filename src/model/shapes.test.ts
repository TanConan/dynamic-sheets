import { describe, expect, it } from "vitest";

import { createElement, type ShapeElement } from "@/model/elements";
import { absolutePoints, clampPoint, defaultLinePoints, fitLine, insertedPoint, removedPoint, resizedLine, shapeDisplayPatch } from "@/model/shapes";

function line(rect: { x: number; y: number; w: number; h: number }, points: ShapeElement["points"]): ShapeElement {
  return { ...createElement("shape", rect), ...rect, display: "line", points };
}

describe("shapes", () => {
  it("draws a new line through the middle of its box", () => {
    expect(defaultLinePoints({ w: 8, h: 1 })).toEqual([
      [0, 1],
      [16, 1],
    ]);
    expect(defaultLinePoints({ w: 8, h: 4 })).toEqual([
      [0, 5],
      [16, 5],
    ]);
  });

  it("switches to a line with the default points and drops them when switching away", () => {
    const shape = { ...createElement("shape", { x: 2, y: 3 }), w: 4, h: 2 };
    expect(shapeDisplayPatch(shape, "line")).toEqual({
      display: "line",
      points: [
        [0, 1],
        [8, 1],
      ],
      closed: false,
      x: 2,
      y: 4,
      w: 4,
      h: 1,
    });
    expect(
      shapeDisplayPatch(
        {
          ...shape,
          display: "line",
          points: [
            [0, 0],
            [8, 4],
          ],
          closed: true,
        },
        "ellipse",
      ),
    ).toEqual({
      display: "ellipse",
      points: [],
      closed: false,
    });
  });

  it("fits the box around the points in whole cells", () => {
    expect(
      fitLine([
        [3, 1],
        [10, 7],
      ]),
    ).toEqual({
      rect: { x: 1, y: 0, w: 4, h: 4 },
      points: [
        [1, 1],
        [8, 7],
      ],
    });
    expect(
      fitLine([
        [4, 4],
        [8, 4],
      ]).rect,
    ).toEqual({ x: 2, y: 2, w: 2, h: 1 });
  });

  it("keeps the fitted box inside the page", () => {
    expect(
      fitLine(
        [
          [0, 10],
          [4, 10],
        ],
        { columns: 4, rows: 5 },
      ),
    ).toEqual({
      rect: { x: 0, y: 4, w: 2, h: 1 },
      points: [
        [0, 2],
        [4, 2],
      ],
    });
    expect(clampPoint([-3, 99], { columns: 4, rows: 5 })).toEqual([0, 10]);
  });

  it("scales the points of a resized line and fits the box again", () => {
    const shape = line({ x: 0, y: 0, w: 4, h: 2 }, [
      [0, 0],
      [8, 4],
    ]);
    expect(resizedLine(shape, { x: 1, y: 1, w: 2, h: 4 })).toEqual({
      rect: { x: 1, y: 1, w: 2, h: 4 },
      points: [
        [0, 0],
        [4, 8],
      ],
    });
    expect(absolutePoints({ x: 1, y: 1 }, [[0, 0]])).toEqual([[2, 2]]);
  });

  it("inserts and removes points, keeping at least two", () => {
    const points: ShapeElement["points"] = [
      [0, 0],
      [4, 0],
    ];
    expect(insertedPoint(points, 1, [2, 2])).toEqual([
      [0, 0],
      [2, 2],
      [4, 0],
    ]);
    expect(removedPoint(points, 0)).toEqual(points);
    expect(removedPoint(insertedPoint(points, 1, [2, 2]), 1)).toEqual(points);
  });
});
