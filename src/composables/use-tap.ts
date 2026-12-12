import { useEventListener } from "@vueuse/core";
import type { MaybeRefOrGetter } from "vue";

import type { Position } from "@/model/layout";

export const TAP_TOLERANCE = 10;

export function isWithinTapTolerance(start: Position, end: Position) {
  return Math.hypot(end.x - start.x, end.y - start.y) <= TAP_TOLERANCE;
}

export function focusOpensKeyboard() {
  return matchMedia("(pointer: coarse)").matches;
}

export interface TapOptions {
  touchOnly?: boolean;
}

export function useTap(
  target: MaybeRefOrGetter<EventTarget | null | undefined>,
  onTap: (event: PointerEvent, pressTarget: EventTarget | null) => void,
  options: TapOptions = {},
) {
  let press: { pointerId: number; position: Position; target: EventTarget | null } | undefined;
  const listenerOptions = { capture: true, passive: true };

  useEventListener(
    target,
    "pointerdown",
    (event: PointerEvent) => {
      const counts = event.isPrimary && (options.touchOnly !== true || event.pointerType === "touch");
      press = counts ? { pointerId: event.pointerId, position: { x: event.clientX, y: event.clientY }, target: event.target } : undefined;
    },
    listenerOptions,
  );

  useEventListener(
    target,
    "pointercancel",
    () => {
      press = undefined;
    },
    listenerOptions,
  );

  useEventListener(
    target,
    "pointerup",
    (event: PointerEvent) => {
      const start = press;
      press = undefined;
      if (start !== undefined && start.pointerId === event.pointerId && isWithinTapTolerance(start.position, { x: event.clientX, y: event.clientY })) {
        onTap(event, start.target);
      }
    },
    listenerOptions,
  );
}
