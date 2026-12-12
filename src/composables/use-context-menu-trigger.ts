import { useEventListener } from "@vueuse/core";
import { watch, type MaybeRefOrGetter } from "vue";

import { INTERACTIVE_CONTROLS } from "@/components/ui/interactive";
import { isWithinTapTolerance } from "@/composables/use-tap";
import type { Position } from "@/model/layout";

export const LONG_PRESS_DELAY = 500;

export interface ContextMenuRequest extends Position {
  target: EventTarget | null;
}

export function useContextMenuTrigger(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  open: (request: ContextMenuRequest) => void,
  isMenuOpen: () => boolean,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let heldControl: HTMLElement | null = null;
  let press: (Position & { pointerId: number }) | undefined;
  let openedByLongPress = false;
  let pressOpenedMenu = false;
  const touches = new Set<number>();
  let multiTouch = false;

  const cancelLongPress = () => {
    clearTimeout(timer);
    timer = undefined;
    press = undefined;
  };

  const holdControl = (pressed: EventTarget | null) => {
    heldControl = pressed instanceof Element ? pressed.closest<HTMLElement>(INTERACTIVE_CONTROLS) : null;
    if (heldControl !== null) {
      heldControl.inert = true;
    }
  };

  const releaseControl = () => {
    if (heldControl !== null) {
      heldControl.inert = false;
      heldControl = null;
    }
  };

  watch(isMenuOpen, (isOpen) => {
    if (!isOpen) {
      releaseControl();
    }
  });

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
    pressOpenedMenu = false;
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
      pressOpenedMenu = true;
      cancelLongPress();
      holdControl(event.target);
      open({ ...position, target: event.target });
    }, LONG_PRESS_DELAY);
  });

  useEventListener(target, "pointermove", (event: PointerEvent) => {
    if (press !== undefined && event.pointerId === press.pointerId && !isWithinTapTolerance(press, { x: event.clientX, y: event.clientY })) {
      cancelLongPress();
    }
  });

  useEventListener(
    target,
    "touchend",
    (event: TouchEvent) => {
      if (pressOpenedMenu) {
        pressOpenedMenu = false;
        event.preventDefault();
      }
    },
    { passive: false },
  );

  useEventListener(window, ["pointerup", "pointercancel"], (event: PointerEvent) => {
    touches.delete(event.pointerId);
    cancelLongPress();
    if (!isMenuOpen()) {
      releaseControl();
    }
    if (touches.size === 0) {
      multiTouch = false;
    }
  });
}
