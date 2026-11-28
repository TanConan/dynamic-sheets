import { useEventListener } from "@vueuse/core";
import { nextTick, type ShallowRef } from "vue";

import type { Position } from "@/model/layout";
import { useEditorStore } from "@/stores/editor-store";

const WHEEL_ZOOM_SPEED = 0.002;
const LINE_HEIGHT_IN_PIXELS = 16;
const WHEEL_GESTURE_GAP = 250;

export function useZoomGestures(viewport: Readonly<ShallowRef<HTMLElement | null>>, content: Readonly<ShallowRef<HTMLElement | null>>) {
  const editor = useEditorStore();

  interface ZoomAnchor {
    page: HTMLElement;
    fraction: Position;
  }

  let correction: { anchor: ZoomAnchor; screen: Position } | undefined;
  let wheelAnchor: { anchor: ZoomAnchor; screen: Position; time: number } | undefined;
  let pinch: { distance: number; zoom: number; anchor: ZoomAnchor | undefined } | undefined;

  function anchorAt(screen: Position): ZoomAnchor | undefined {
    const pages = [...(content.value?.querySelectorAll<HTMLElement>("[data-page-id]") ?? [])];
    let nearest: { page: HTMLElement; rect: DOMRect; distance: number } | undefined;
    for (const page of pages) {
      const rect = page.getBoundingClientRect();
      const distance = Math.hypot(Math.max(rect.left - screen.x, 0, screen.x - rect.right), Math.max(rect.top - screen.y, 0, screen.y - rect.bottom));
      if (nearest === undefined || distance < nearest.distance) {
        nearest = { page, rect, distance };
      }
    }
    if (nearest === undefined || nearest.rect.width === 0 || nearest.rect.height === 0) {
      return undefined;
    }
    const { page, rect } = nearest;
    return { page, fraction: { x: (screen.x - rect.left) / rect.width, y: (screen.y - rect.top) / rect.height } };
  }

  function zoomKeeping(anchor: ZoomAnchor | undefined, screen: Position, apply: () => void) {
    if (anchor === undefined) {
      apply();
      return;
    }
    const scheduled = correction !== undefined;
    correction = { anchor, screen };
    apply();
    if (!scheduled) {
      void nextTick(keepAnchorInPlace);
    }
  }

  function keepAnchorInPlace() {
    const current = correction;
    correction = undefined;
    if (current === undefined || viewport.value === null || !current.anchor.page.isConnected) {
      return;
    }
    const { anchor, screen } = current;
    const rect = anchor.page.getBoundingClientRect();
    viewport.value.scrollBy(rect.left + anchor.fraction.x * rect.width - screen.x, rect.top + anchor.fraction.y * rect.height - screen.y);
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
      const screen = { x: event.clientX, y: event.clientY };
      const continues =
        wheelAnchor !== undefined &&
        wheelAnchor.screen.x === screen.x &&
        wheelAnchor.screen.y === screen.y &&
        event.timeStamp - wheelAnchor.time < WHEEL_GESTURE_GAP;
      const anchor = continues ? wheelAnchor?.anchor : anchorAt(screen);
      wheelAnchor = anchor === undefined ? undefined : { anchor, screen, time: event.timeStamp };
      zoomKeeping(anchor, screen, () => editor.setZoom(editor.zoom * Math.exp(-delta * WHEEL_ZOOM_SPEED)));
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
      const center = viewportCenter();
      zoomKeeping(anchorAt(center), center, action);
    }
  });

  useEventListener(
    window,
    "touchstart",
    (event: TouchEvent) => {
      const geometry = event.touches.length === 2 && !isModalOpen() ? touchGeometry(event.touches) : undefined;
      pinch =
        geometry === undefined || geometry.distance === 0 ? undefined : { distance: geometry.distance, zoom: editor.zoom, anchor: anchorAt(geometry.midpoint) };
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
      zoomKeeping(start.anchor, geometry.midpoint, () => editor.setZoom((start.zoom * geometry.distance) / start.distance));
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
