import type { Grid, PageSize } from "@/model/sheet";

export interface GridSize {
  columns: number;
  rows: number;
}

export interface Position {
  x: number;
  y: number;
}

export interface Rect extends Position {
  w: number;
  h: number;
}

const EPSILON = 1e-9;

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

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
