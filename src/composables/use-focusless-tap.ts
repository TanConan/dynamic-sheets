import { isWithinTapTolerance } from "@/composables/use-tap";
import type { Position } from "@/model/layout";

export function useFocuslessTap() {
  let touchStart: Position | undefined;

  function rememberTouch(event: TouchEvent) {
    const [touch] = event.touches;
    touchStart = event.touches.length === 1 && touch !== undefined ? { x: touch.clientX, y: touch.clientY } : undefined;
  }

  function isTap(event: TouchEvent) {
    const start = touchStart;
    const [touch] = event.changedTouches;
    touchStart = undefined;
    if (event.cancelable) {
      event.preventDefault();
    }
    return start !== undefined && touch !== undefined && isWithinTapTolerance(start, { x: touch.clientX, y: touch.clientY });
  }

  return { rememberTouch, isTap };
}
