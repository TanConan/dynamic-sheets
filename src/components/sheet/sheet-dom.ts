import type { Position, Rect } from "@/model/layout";
import type { PageArea, PageCell } from "@/stores/design-store";

export const SHEET_VIEWPORT_SELECTOR = "[data-sheet-viewport]";

export function pageGridOf(node: Element) {
  return node.closest<HTMLElement>("[data-page-id]");
}

export function elementNodeOf(node: Element) {
  return node.closest<HTMLElement>("[data-element-id]");
}

export function findElementNode(elementId: string) {
  return document.querySelector<HTMLElement>(`[data-element-id="${CSS.escape(elementId)}"]`);
}

export function pageGridAt(point: Position) {
  const viewport = document.querySelector<HTMLElement>(SHEET_VIEWPORT_SELECTOR);
  return [...(viewport?.querySelectorAll<HTMLElement>("[data-page-id]") ?? [])].find((grid) => {
    const rect = grid.getBoundingClientRect();
    return point.x >= rect.left && point.x < rect.right && point.y >= rect.top && point.y < rect.bottom;
  });
}

export function cellSizeOf(grid: HTMLElement, columns: number) {
  return grid.getBoundingClientRect().width / columns;
}

export function pointerCell(grid: HTMLElement, columns: number, point: Position): Position {
  const rect = grid.getBoundingClientRect();
  const cell = rect.width / columns;
  return { x: (point.x - rect.left) / cell, y: (point.y - rect.top) / cell };
}

export function pageCellAt(node: Element | null, point: Position, columns: number): PageCell | undefined {
  const grid = node === null ? null : pageGridOf(node);
  const pageId = grid?.dataset.pageId;
  if (grid === null || grid === undefined || pageId === undefined) {
    return undefined;
  }
  const cell = pointerCell(grid, columns, point);
  return { pageId, position: { x: Math.floor(cell.x), y: Math.floor(cell.y) } };
}

export function visiblePageAreas(columns: number, rows: number): PageArea[] {
  const viewport = document.querySelector<HTMLElement>(SHEET_VIEWPORT_SELECTOR);
  if (viewport === null) {
    return [];
  }
  const visible = viewport.getBoundingClientRect();
  return [...viewport.querySelectorAll<HTMLElement>("[data-page-id]")].flatMap((grid) => {
    const rect = grid.getBoundingClientRect();
    const cell = rect.width / columns;
    const area = visibleCells(rect, visible, cell, { columns, rows });
    return area === undefined || grid.dataset.pageId === undefined ? [] : [{ pageId: grid.dataset.pageId, area }];
  });
}

function visibleCells(page: DOMRect, viewport: DOMRect, cell: number, size: { columns: number; rows: number }): Rect | undefined {
  const x = Math.max(0, Math.ceil((viewport.left - page.left) / cell));
  const y = Math.max(0, Math.ceil((viewport.top - page.top) / cell));
  const right = Math.min(size.columns, Math.floor((viewport.right - page.left) / cell));
  const bottom = Math.min(size.rows, Math.floor((viewport.bottom - page.top) / cell));
  return right > x && bottom > y ? { x, y, w: right - x, h: bottom - y } : undefined;
}

export function flashElement(elementId: string) {
  const highlight = "color-mix(in oklch, var(--color-primary) 55%, transparent)";
  const ring = `0 0 0 calc(4px / var(--sheet-zoom, 1)) ${highlight}`;
  findElementNode(elementId)?.animate(
    [
      { boxShadow: "0 0 0 0 transparent", backgroundColor: "transparent" },
      { boxShadow: ring, backgroundColor: "color-mix(in oklch, var(--color-primary) 14%, transparent)", offset: 0.15 },
      { boxShadow: ring, backgroundColor: "color-mix(in oklch, var(--color-primary) 14%, transparent)", offset: 0.6 },
      { boxShadow: "0 0 0 0 transparent", backgroundColor: "transparent" },
    ],
    { duration: 1600, easing: "ease-in-out" },
  );
}
