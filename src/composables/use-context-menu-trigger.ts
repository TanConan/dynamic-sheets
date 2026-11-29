import { useEventListener } from "@vueuse/core";
import type { MaybeRefOrGetter } from "vue";

import { isWithinTapTolerance } from "@/composables/use-tap";
import type { Position } from "@/model/layout";

export const LONG_PRESS_DELAY = 500;

export interface ContextMenuRequest extends Position {
  target: EventTarget | null;
}

export function useContextMenuTrigger(target: MaybeRefOrGetter<HTMLElement | null | undefined>, open: (request: ContextMenuRequest) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let press: (Position & { pointerId: number }) | undefined;
  let openedByLongPress = false;
  const touches = new Set<number>();
  let multiTouch = false;

  const cancelLongPress = () => {
    clearTimeout(timer);
    timer = undefined;
    press = undefined;
  };

  useEventListener(target, "contextmenu", (event: MouseEvent) => {
    event.preventDefault();
    cancelLongPress();
    if (openedByLongPress || multiTouch) {
      openedByLongPress = false;
      return;
    }
    open({ x: event.clientX, y: event.clientY, target: event.target });
  });

  useEventListener(target, "pointerdown", (event: PointerEvent) => {
    openedByLongPress = false;
    if (event.pointerType !== "touch") {
      return;
    }
    touches.add(event.pointerId);
    cancelLongPress();
    if (touches.size > 1) {
      multiTouch = true;
    }
    if (multiTouch) {
      return;
    }
    const position = { x: event.clientX, y: event.clientY };
    press = { ...position, pointerId: event.pointerId };
    timer = setTimeout(() => {
      openedByLongPress = true;
      cancelLongPress();
      open({ ...position, target: event.target });
    }, LONG_PRESS_DELAY);
  });

  useEventListener(target, "pointermove", (event: PointerEvent) => {
    if (press !== undefined && event.pointerId === press.pointerId && !isWithinTapTolerance(press, { x: event.clientX, y: event.clientY })) {
      cancelLongPress();
    }
  });

  useEventListener(window, ["pointerup", "pointercancel"], (event: PointerEvent) => {
    touches.delete(event.pointerId);
    cancelLongPress();
    if (touches.size === 0) {
      multiTouch = false;
    }
  });
}
