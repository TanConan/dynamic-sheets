import { useEventListener } from "@vueuse/core";
import { ref, type ShallowRef } from "vue";

import { elementNodeOf, pageGridOf, pointerCell } from "@/components/sheet/sheet-dom";
import { LONG_PRESS_DELAY } from "@/composables/use-context-menu-trigger";
import type { Position, ResizeHandle } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const DRAG_THRESHOLD = 4;
const TAP_TOLERANCE = 10;
const IGNORED_TARGETS = "button, [popover]";

type Press =
  | { kind: "element"; elementId: string; pageId: string; grid: HTMLElement; start: Position; dragging: boolean; collapseOnClick: boolean }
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

  const band = ref<SelectionBand | null>(null);
  let press: Press | undefined;
  let tap: { pointerId: number; target: Element; start: Position; time: number } | undefined;
  const activePointers = new Set<number>();

  const isAdditive = (event: PointerEvent) => event.shiftKey || event.ctrlKey || event.metaKey;
  const clientPoint = (event: PointerEvent): Position => ({ x: event.clientX, y: event.clientY });

  function capture(event: PointerEvent) {
    viewport.value?.setPointerCapture(event.pointerId);
  }

  function startTap(event: PointerEvent, target: Element) {
    tap = { pointerId: event.pointerId, target, start: clientPoint(event), time: event.timeStamp };
  }

  function handlePointerDown(event: PointerEvent) {
    tap = undefined;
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
      design.select(elementId);
    }
    press = { kind: "element", elementId, pageId, grid, start: clientPoint(event), dragging: false, collapseOnClick: wasSelected };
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
    if (tap !== undefined && event.pointerId === tap.pointerId && Math.hypot(event.clientX - tap.start.x, event.clientY - tap.start.y) > TAP_TOLERANCE) {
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
    const cell = press.grid.getBoundingClientRect().width / sheetStore.grid.columns;
    design.updateGesture(
      { x: Math.round((point.x - press.start.x) / cell), y: Math.round((point.y - press.start.y) / cell) },
      pointerCell(press.grid, sheetStore.grid.columns, point),
    );
  }

  function handlePointerUp() {
    const finished = press;
    press = undefined;
    band.value = null;
    if (finished === undefined) {
      return;
    }
    if (finished.kind === "band") {
      if (!finished.moved) {
        design.setSelection(finished.base);
      }
      return;
    }
    if (finished.kind === "element" && !finished.dragging) {
      if (finished.collapseOnClick) {
        design.select(finished.elementId);
      }
      return;
    }
    design.finishGesture();
  }

  function handlePointerCancel() {
    tap = undefined;
    press = undefined;
    band.value = null;
    design.cancelGesture();
  }

  function finishTap(event: PointerEvent) {
    const finished = tap;
    tap = undefined;
    if (finished === undefined || event.pointerId !== finished.pointerId || event.timeStamp - finished.time >= LONG_PRESS_DELAY || editor.mode !== "design") {
      return;
    }
    const elementId = elementNodeOf(finished.target)?.dataset.elementId;
    if (elementId === undefined) {
      design.clearSelection();
    } else if (!design.isSelected(elementId)) {
      design.select(elementId);
    }
  }

  function updateBand(start: Position, point: Position, base: readonly string[]) {
    const rect = { left: Math.min(start.x, point.x), top: Math.min(start.y, point.y), width: Math.abs(point.x - start.x), height: Math.abs(point.y - start.y) };
    band.value = rect;
    const hits = [...(viewport.value?.querySelectorAll<HTMLElement>("[data-element-id]") ?? [])].filter((node) => {
      const bounds = node.getBoundingClientRect();
      return bounds.left < rect.left + rect.width && rect.left < bounds.right && bounds.top < rect.top + rect.height && rect.top < bounds.bottom;
    });
    design.setSelection([...base, ...hits.flatMap((node) => node.dataset.elementId ?? [])]);
  }

  useEventListener(viewport, "pointerdown", handlePointerDown);
  useEventListener(viewport, "pointermove", handlePointerMove);
  useEventListener(viewport, "pointerup", (event: PointerEvent) => {
    finishTap(event);
    handlePointerUp();
  });
  useEventListener(viewport, "pointercancel", handlePointerCancel);
  useEventListener(window, ["pointerup", "pointercancel"], (event: PointerEvent) => activePointers.delete(event.pointerId));
  useEventListener(viewport, "lostpointercapture", (event: PointerEvent) => {
    if (event.target === viewport.value && press !== undefined) {
      handlePointerUp();
    }
  });

  return { band };
}
