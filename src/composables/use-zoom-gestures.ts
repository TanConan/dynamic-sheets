import { useEventListener } from "@vueuse/core";
import { nextTick, type ShallowRef } from "vue";

import type { Position } from "@/model/layout";
import { useEditorStore } from "@/stores/editor-store";

const WHEEL_ZOOM_SPEED = 0.002;
const LINE_HEIGHT_IN_PIXELS = 16;

export function useZoomGestures(viewport: Readonly<ShallowRef<HTMLElement | null>>, content: Readonly<ShallowRef<HTMLElement | null>>) {
  const editor = useEditorStore();

  interface PendingZoom {
    anchor: Position;
    target: Position;
    pageBefore: DOMRect;
    renderedZoom: number;
  }

  let pending: PendingZoom | undefined;
  let pinch: { distance: number; zoom: number; midpoint: Position } | undefined;

  async function zoomAround(apply: () => void, anchor: Position, target: Position = anchor) {
    const page = content.value?.querySelector("[data-page-id]");
    if (viewport.value === null || !(page instanceof HTMLElement)) {
      return;
    }

    if (pending !== undefined) {
      pending.target = target;
      apply();
      return;
    }

    const current: PendingZoom = { anchor, target, pageBefore: page.getBoundingClientRect(), renderedZoom: editor.renderedZoom };
    pending = current;
    apply();
    await nextTick();
    pending = undefined;

    const pageAfter = page.getBoundingClientRect();
    const ratio = editor.renderedZoom / current.renderedZoom;
    viewport.value?.scrollBy(
      pageAfter.left + (current.anchor.x - current.pageBefore.left) * ratio - current.target.x,
      pageAfter.top + (current.anchor.y - current.pageBefore.top) * ratio - current.target.y,
    );
  }

  function viewportCenter(): Position {
    const rect = viewport.value?.getBoundingClientRect();
    return rect === undefined ? { x: 0, y: 0 } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  useEventListener(
    window,
    "wheel",
    (event: WheelEvent) => {
      if (!event.ctrlKey) {
        return;
      }
      event.preventDefault();
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * LINE_HEIGHT_IN_PIXELS : event.deltaY;
      void zoomAround(() => editor.setZoom(editor.zoom * Math.exp(-delta * WHEEL_ZOOM_SPEED)), { x: event.clientX, y: event.clientY });
    },
    { passive: false },
  );

  useEventListener(window, "keydown", (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
      return;
    }
    const actions: Record<string, () => void> = {
      "+": editor.zoomIn,
      "=": editor.zoomIn,
      "-": editor.zoomOut,
      "0": editor.resetZoom,
    };
    const action = actions[event.key];
    if (action !== undefined) {
      event.preventDefault();
      void zoomAround(action, viewportCenter());
    }
  });

  useEventListener(
    window,
    "touchstart",
    (event: TouchEvent) => {
      const geometry = event.touches.length === 2 && !isModalOpen() ? touchGeometry(event.touches) : undefined;
      pinch = geometry === undefined || geometry.distance === 0 ? undefined : { ...geometry, zoom: editor.zoom };
    },
    { passive: true },
  );

  useEventListener(
    window,
    "touchmove",
    (event: TouchEvent) => {
      const start = pinch;
      const geometry = event.touches.length === 2 ? touchGeometry(event.touches) : undefined;
      if (start === undefined || geometry === undefined) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      const previousMidpoint = start.midpoint;
      start.midpoint = geometry.midpoint;
      void zoomAround(() => editor.setZoom((start.zoom * geometry.distance) / start.distance), previousMidpoint, geometry.midpoint);
    },
    { passive: false },
  );

  useEventListener(window, ["touchend", "touchcancel"], (event: TouchEvent) => {
    if (event.touches.length < 2) {
      pinch = undefined;
    }
  });
}

function touchGeometry(touches: TouchList) {
  const [first, second] = [touches[0], touches[1]];
  if (first === undefined || second === undefined) {
    return undefined;
  }
  return {
    distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
    midpoint: { x: (first.clientX + second.clientX) / 2, y: (first.clientY + second.clientY) / 2 },
  };
}

function isModalOpen() {
  return document.querySelector("dialog:modal") !== null;
}
