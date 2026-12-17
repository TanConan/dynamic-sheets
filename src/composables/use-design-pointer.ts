import { useEventListener } from "@vueuse/core";
import { ref, type ShallowRef } from "vue";

import { cellSizeOf, elementNodeOf, pageGridAt, pageGridOf, pointerCell } from "@/components/sheet/sheet-dom";
import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import { LONG_PRESS_DELAY } from "@/composables/use-context-menu-trigger";
import { isWithinTapTolerance } from "@/composables/use-tap";
import type { Position, ResizeHandle } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const DRAG_THRESHOLD = 4;
const DOUBLE_TAP_DELAY = 350;
const DOUBLE_TAP_DISTANCE = 30;
const IGNORED_TARGETS = "button, [popover], [data-overlay]";

type Press =
  | {
      kind: "element";
      elementId: string;
      pageId: string;
      grid: HTMLElement;
      start: Position;
      startCell: Position;
      dragging: boolean;
      collapseOnClick: boolean;
    }
  | { kind: "resize"; grid: HTMLElement; start: Position }
  | { kind: "band"; start: Position; base: readonly string[]; moved: boolean };

export interface SelectionBand {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function useDesignPointer(viewport: Readonly<ShallowRef<HTMLElement | null>>) {
  const editor = useEditorStore();
  const design = useDesignStore();
  const sheetStore = useSheetStore();
  const dialogs = useDialogStore();

  const band = ref<SelectionBand | null>(null);
  let press: Press | undefined;
  let tap: { pointerId: number; target: Element; start: Position; time: number } | undefined;
  let lastTap: { elementId: string; point: Position; time: number } | undefined;
  let suppressTapClick = false;
  const activePointers = new Set<number>();

  const isAdditive = (event: PointerEvent) => event.shiftKey || hasCommandModifier(event);
  const clientPoint = (event: PointerEvent): Position => ({ x: event.clientX, y: event.clientY });

  function capture(event: PointerEvent) {
    viewport.value?.setPointerCapture(event.pointerId);
  }

  function startTap(event: PointerEvent, target: Element) {
    tap = { pointerId: event.pointerId, target, start: clientPoint(event), time: event.timeStamp };
  }

  function handlePointerDown(event: PointerEvent) {
    tap = undefined;
    suppressTapClick = false;
    activePointers.add(event.pointerId);
    if (activePointers.size > 1) {
      handlePointerCancel();
      return;
    }
    if (editor.mode !== "design" || event.button !== 0 || !(event.target instanceof Element) || event.target.closest(IGNORED_TARGETS) !== null) {
      return;
    }
    const handle = event.target.closest<HTMLElement>("[data-resize-handle]");
    if (handle !== null) {
      startResize(event, handle);
      return;
    }
    const pointHandle = event.target.closest<HTMLElement>("[data-line-point], [data-line-insert]");
    if (pointHandle !== null) {
      startPointDrag(event, pointHandle);
      return;
    }

    const node = elementNodeOf(event.target);
    const grid = node === null ? null : pageGridOf(node);
    const elementId = node?.dataset.elementId;
    const pageId = grid?.dataset.pageId;

    if (node === null || grid === null || elementId === undefined || pageId === undefined) {
      startBand(event, event.target);
      return;
    }

    if (isAdditive(event)) {
      design.toggle(elementId);
      return;
    }

    const wasSelected = design.isSelected(elementId);
    if (!wasSelected) {
      if (event.pointerType === "touch") {
        startTap(event, event.target);
        return;
      }
      design.pick(elementId);
    }
    const start = clientPoint(event);
    press = {
      kind: "element",
      elementId,
      pageId,
      grid,
      start,
      startCell: pointerCell(grid, sheetStore.grid.columns, start),
      dragging: false,
      collapseOnClick: wasSelected,
    };
  }

  function startResize(event: PointerEvent, handle: HTMLElement) {
    const grid = pageGridOf(handle);
    const elementId = handle.closest<HTMLElement>("[data-resize-for]")?.dataset.resizeFor;
    const pageId = grid?.dataset.pageId;
    const direction = handle.dataset.resizeHandle as ResizeHandle | undefined;
    if (grid === null || elementId === undefined || pageId === undefined || direction === undefined) {
      return;
    }
    press = { kind: "resize", grid, start: clientPoint(event) };
    design.startResize(elementId, direction, pageId, pointerCell(grid, sheetStore.grid.columns, clientPoint(event)));
    capture(event);
  }

  function startPointDrag(event: PointerEvent, handle: HTMLElement) {
    const grid = pageGridOf(handle);
    const elementId = handle.closest<HTMLElement>("[data-line-for]")?.dataset.lineFor;
    const pageId = grid?.dataset.pageId;
    const insert = handle.dataset.lineInsert !== undefined;
    const index = Number(insert ? handle.dataset.lineInsert : handle.dataset.linePoint);
    if (grid === null || elementId === undefined || pageId === undefined || Number.isNaN(index)) {
      return;
    }
    press = { kind: "resize", grid, start: clientPoint(event) };
    design.startPointDrag(elementId, index, insert, pageId, pointerCell(grid, sheetStore.grid.columns, clientPoint(event)));
    capture(event);
  }

  function startBand(event: PointerEvent, target: Element) {
    if (event.pointerType === "touch") {
      startTap(event, target);
    }
    if (event.pointerType !== "mouse") {
      return;
    }
    press = { kind: "band", start: clientPoint(event), base: isAdditive(event) ? [...design.selectedIds] : [], moved: false };
    capture(event);
  }

  function handlePointerMove(event: PointerEvent) {
    if (tap !== undefined && event.pointerId === tap.pointerId && !isWithinTapTolerance(tap.start, clientPoint(event))) {
      tap = undefined;
    }
    if (press === undefined) {
      return;
    }
    const point = clientPoint(event);
    const distance = Math.hypot(point.x - press.start.x, point.y - press.start.y);

    if (press.kind === "band") {
      press.moved ||= distance >= DRAG_THRESHOLD;
      if (press.moved) {
        updateBand(press.start, point, press.base);
      }
      return;
    }

    if (press.kind === "element" && !press.dragging) {
      if (distance < DRAG_THRESHOLD) {
        return;
      }
      press.dragging = true;
      capture(event);
      design.startMove(press.pageId, pointerCell(press.grid, sheetStore.grid.columns, point));
    }

    if (design.gesture === null) {
      return;
    }
    if (press.kind === "element") {
      updateMove(press, point);
      return;
    }
    const cell = cellSizeOf(press.grid, sheetStore.grid.columns);
    design.updateGesture(
      { x: Math.round((point.x - press.start.x) / cell), y: Math.round((point.y - press.start.y) / cell) },
      pointerCell(press.grid, sheetStore.grid.columns, point),
    );
  }

  function updateMove(move: Extract<Press, { kind: "element" }>, point: Position) {
    const grid = pageGridAt(point) ?? move.grid;
    const pageId = grid.dataset.pageId;
    if (pageId === undefined) {
      return;
    }
    move.grid = grid;
    const cell = pointerCell(grid, sheetStore.grid.columns, point);
    design.updateGesture({ x: Math.round(cell.x - move.startCell.x), y: Math.round(cell.y - move.startCell.y) }, cell, pageId);
  }

  function handlePointerUp(): string | undefined {
    const finished = press;
    press = undefined;
    band.value = null;
    if (finished === undefined) {
      return undefined;
    }
    if (finished.kind === "band") {
      if (!finished.moved) {
        design.setSelection(finished.base);
      }
      return undefined;
    }
    if (finished.kind === "element" && !finished.dragging) {
      if (finished.collapseOnClick) {
        design.collapseTo(finished.elementId);
      }
      return finished.elementId;
    }
    design.finishGesture();
    return undefined;
  }

  function handlePointerCancel() {
    tap = undefined;
    press = undefined;
    band.value = null;
    design.cancelGesture();
  }

  function finishTap(event: PointerEvent): string | undefined {
    const finished = tap;
    tap = undefined;
    if (finished === undefined || event.pointerId !== finished.pointerId || event.timeStamp - finished.time >= LONG_PRESS_DELAY || editor.mode !== "design") {
      return undefined;
    }
    const elementId = elementNodeOf(finished.target)?.dataset.elementId;
    if (elementId === undefined) {
      design.clearSelection();
    } else if (!design.isSelected(elementId)) {
      design.pick(elementId);
    }
    return elementId;
  }

  function detectDoubleTap(event: PointerEvent, elementId: string | undefined) {
    const point = clientPoint(event);
    const previous = lastTap;
    lastTap = elementId === undefined ? undefined : { elementId, point, time: event.timeStamp };
    if (
      previous === undefined ||
      previous.elementId !== elementId ||
      event.timeStamp - previous.time > DOUBLE_TAP_DELAY ||
      Math.hypot(point.x - previous.point.x, point.y - previous.point.y) > DOUBLE_TAP_DISTANCE
    ) {
      return;
    }
    lastTap = undefined;
    suppressTapClick = true;
    setTimeout(() => {
      if (dialogs.current === null) {
        dialogs.open({ kind: "element", elementId: previous.elementId });
      }
    });
  }

  function updateBand(start: Position, point: Position, base: readonly string[]) {
    const rect = { left: Math.min(start.x, point.x), top: Math.min(start.y, point.y), width: Math.abs(point.x - start.x), height: Math.abs(point.y - start.y) };
    band.value = rect;
    const hits = [...(viewport.value?.querySelectorAll<HTMLElement>("[data-element-id]") ?? [])].filter((node) => {
      const bounds = node.getBoundingClientRect();
      return bounds.left < rect.left + rect.width && rect.left < bounds.right && bounds.top < rect.top + rect.height && rect.top < bounds.bottom;
    });
    design.setSelection([...base, ...hits.flatMap((node) => (node.dataset.elementId === undefined ? [] : design.unitOf(node.dataset.elementId)))]);
  }

  useEventListener(viewport, "pointerdown", handlePointerDown);
  useEventListener(viewport, "pointermove", handlePointerMove);
  useEventListener(viewport, "pointerup", (event: PointerEvent) => {
    const tapped = finishTap(event);
    const pressed = handlePointerUp();
    if (event.pointerType === "touch") {
      detectDoubleTap(event, tapped ?? pressed);
    }
  });
  useEventListener(
    viewport,
    "touchend",
    (event: TouchEvent) => {
      if (suppressTapClick && event.cancelable) {
        event.preventDefault();
      }
      suppressTapClick = false;
    },
    { passive: false },
  );
  useEventListener(viewport, "pointercancel", handlePointerCancel);
  useEventListener(window, ["pointerup", "pointercancel"], (event: PointerEvent) => activePointers.delete(event.pointerId));
  useEventListener(viewport, "lostpointercapture", (event: PointerEvent) => {
    if (event.target === viewport.value && press !== undefined) {
      handlePointerUp();
    }
  });

  return { band };
}
