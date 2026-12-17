import type { Point, ShapeDisplay, ShapeElement } from "@/model/elements";
import type { GridSize, Rect } from "@/model/layout";

export const HALF_CELLS = 2;

export const MIN_LINE_POINTS = 2;

export type ShapePatch = Pick<ShapeElement, "display" | "points" | "closed"> & Partial<Rect>;

export function defaultLinePoints({ w, h }: Pick<Rect, "w" | "h">): Point[] {
  const middleRow = Math.floor(h / 2) * HALF_CELLS + 1;
  return [
    [0, middleRow],
    [w * HALF_CELLS, middleRow],
  ];
}

export function shapeDisplayPatch(element: ShapeElement, display: ShapeDisplay): ShapePatch {
  if (display !== "line") {
    return { display, points: [], closed: false };
  }
  if (element.display === "line") {
    return { display, points: element.points.map(copyPoint), closed: element.closed };
  }
  const line = fitLine(absolutePoints(element, defaultLinePoints(element)));
  return { display, points: line.points, closed: false, ...line.rect };
}

export function absolutePoints(rect: Pick<Rect, "x" | "y">, points: readonly Point[]): Point[] {
  return points.map(([x, y]) => [rect.x * HALF_CELLS + x, rect.y * HALF_CELLS + y]);
}

export function clampPoint([x, y]: Point, size: GridSize): Point {
  return [Math.min(Math.max(Math.round(x), 0), size.columns * HALF_CELLS), Math.min(Math.max(Math.round(y), 0), size.rows * HALF_CELLS)];
}

export function fitLine(absolute: readonly Point[], size?: GridSize): { rect: Rect; points: Point[] } {
  const xs = absolute.map(([x]) => x);
  const ys = absolute.map(([, y]) => y);
  const left = Math.floor(Math.min(...xs) / HALF_CELLS);
  const top = Math.floor(Math.min(...ys) / HALF_CELLS);
  const w = Math.max(1, Math.ceil(Math.max(...xs) / HALF_CELLS) - left);
  const h = Math.max(1, Math.ceil(Math.max(...ys) / HALF_CELLS) - top);
  const x = size === undefined ? left : Math.max(0, Math.min(left, size.columns - w));
  const y = size === undefined ? top : Math.max(0, Math.min(top, size.rows - h));
  return { rect: { x, y, w, h }, points: absolute.map(([px, py]) => [px - x * HALF_CELLS, py - y * HALF_CELLS]) };
}

export function scaledPoints(points: readonly Point[], from: Pick<Rect, "w" | "h">, to: Pick<Rect, "w" | "h">): Point[] {
  return points.map(([x, y]) => [Math.round((x * to.w) / from.w), Math.round((y * to.h) / from.h)]);
}

export function resizedLine(element: ShapeElement, rect: Rect): { rect: Rect; points: Point[] } {
  const scaled = scaledPoints(element.points, element, rect);
  return fitLine(absolutePoints(rect, scaled));
}

export function movedPoint(points: readonly Point[], index: number, point: Point): Point[] {
  return points.map((current, at) => (at === index ? copyPoint(point) : copyPoint(current)));
}

export function insertedPoint(points: readonly Point[], index: number, point: Point): Point[] {
  return [...points.slice(0, index).map(copyPoint), copyPoint(point), ...points.slice(index).map(copyPoint)];
}

export function removedPoint(points: readonly Point[], index: number): Point[] {
  return points.length <= MIN_LINE_POINTS ? points.map(copyPoint) : points.filter((_, at) => at !== index).map(copyPoint);
}

export function segmentMidpoint(a: Point, b: Point): { x: number; y: number } {
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
}

function copyPoint([x, y]: Point): Point {
  return [x, y];
}
