import { useEventListener } from "@vueuse/core";

const TAP_TOLERANCE = 10;
const KEEPS_FOCUS = "input, select, textarea, button, a[href], label, summary, [contenteditable], [tabindex]:not([tabindex='-1']), [role='listbox']";

export function useReleaseFocusOnEmptyTap() {
  let press: { pointerId: number; x: number; y: number } | undefined;

  useEventListener(
    document,
    "pointerdown",
    (event: PointerEvent) => {
      press = event.pointerType === "touch" && event.isPrimary ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
    },
    { capture: true, passive: true },
  );

  useEventListener(
    document,
    "pointercancel",
    () => {
      press = undefined;
    },
    { capture: true, passive: true },
  );

  useEventListener(
    document,
    "pointerup",
    (event: PointerEvent) => {
      const start = press;
      press = undefined;
      const tapped =
        start !== undefined && start.pointerId === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) <= TAP_TOLERANCE;
      const onFocusable = event.target instanceof Element && event.target.closest(KEEPS_FOCUS) !== null;
      const focused = document.activeElement;
      if (tapped && !onFocusable && focused instanceof HTMLElement && focused !== document.body) {
        focused.blur();
      }
    },
    { capture: true, passive: true },
  );
}
