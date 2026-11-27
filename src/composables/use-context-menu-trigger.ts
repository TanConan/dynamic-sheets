import { useEventListener } from "@vueuse/core";
import type { MaybeRefOrGetter } from "vue";

import type { Position } from "@/model/layout";

const LONG_PRESS_DELAY = 500;
const MOVE_TOLERANCE = 10;

export interface ContextMenuRequest extends Position {
  target: EventTarget | null;
}

export function useContextMenuTrigger(target: MaybeRefOrGetter<HTMLElement | null | undefined>, open: (request: ContextMenuRequest) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: Position | undefined;
  let openedByLongPress = false;

  const cancelLongPress = () => {
    clearTimeout(timer);
    timer = undefined;
    start = undefined;
  };

  useEventListener(target, "contextmenu", (event: MouseEvent) => {
    event.preventDefault();
    cancelLongPress();
    if (openedByLongPress) {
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
    const position = { x: event.clientX, y: event.clientY };
    start = position;
    timer = setTimeout(() => {
      openedByLongPress = true;
      cancelLongPress();
      open({ ...position, target: event.target });
    }, LONG_PRESS_DELAY);
  });

  useEventListener(target, "pointermove", (event: PointerEvent) => {
    if (start !== undefined && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE) {
      cancelLongPress();
    }
  });

  useEventListener(target, ["pointerup", "pointercancel"], cancelLongPress);
}
