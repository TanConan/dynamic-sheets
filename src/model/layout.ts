import { clamp } from "@/model/clamp";
import type { Grid, PageSize } from "@/model/sheet";

export interface GridSize {
  columns: number;
  rows: number;
}

export interface Position {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface Rect extends Position, Size {}

export const resizeHandles = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

export type ResizeHandle = (typeof resizeHandles)[number];

const EPSILON = 1e-9;

export function gridAreaOf(rect: Rect) {
  return `${rect.y + 1} / ${rect.x + 1} / span ${rect.h} / span ${rect.w}`;
}

export function gridSize(page: PageSize, grid: Grid): GridSize {
  return {
    columns: Math.max(1, Math.floor(page.width / grid.cellSize + EPSILON)),
    rows: Math.max(1, Math.floor(page.height / grid.cellSize + EPSILON)),
  };
}

export function clampRect(rect: Rect, size: GridSize): Rect {
  const w = clamp(Math.round(rect.w), 1, size.columns);
  const h = clamp(Math.round(rect.h), 1, size.rows);
  return {
    x: clamp(Math.round(rect.x), 0, size.columns - w),
    y: clamp(Math.round(rect.y), 0, size.rows - h),
    w,
    h,
  };
}

export function clampDelta(rects: readonly Rect[], delta: Position, size: GridSize): Position {
  let x = Math.round(delta.x);
  let y = Math.round(delta.y);
  for (const rect of rects) {
    x = clamp(x, -rect.x, size.columns - rect.x - rect.w);
    y = clamp(y, -rect.y, size.rows - rect.y - rect.h);
  }
  return { x, y };
}

export function resizeRect(rect: Rect, handle: ResizeHandle, delta: Position, size: GridSize): Rect {
  let { x, y, w, h } = rect;
  const dx = Math.round(delta.x);
  const dy = Math.round(delta.y);
  if (handle.includes("w")) {
    x = clamp(rect.x + dx, 0, rect.x + rect.w - 1);
    w = rect.x + rect.w - x;
  }
  if (handle.includes("e")) {
    w = clamp(rect.w + dx, 1, size.columns - rect.x);
  }
  if (handle.includes("n")) {
    y = clamp(rect.y + dy, 0, rect.y + rect.h - 1);
    h = rect.y + rect.h - y;
  }
  if (handle.includes("s")) {
    h = clamp(rect.h + dy, 1, size.rows - rect.y);
  }
  return { x, y, w, h };
}

export function rectsOverlap(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function rectContains(outer: Rect, inner: Rect) {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

export function findFreeSpot(size: Size, occupied: readonly Rect[], area: Rect): Position | undefined {
  for (let y = area.y; y + size.h <= area.y + area.h; y++) {
    for (let x = area.x; x + size.w <= area.x + area.w; x++) {
      if (!occupied.some((rect) => rectsOverlap({ x, y, ...size }, rect))) {
        return { x, y };
      }
    }
  }
  return undefined;
}

export function boundingRect(rects: readonly Rect[]): Rect {
  if (rects.length === 0) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.w));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.h));
  return { x, y, w: right - x, h: bottom - y };
}
