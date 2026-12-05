import { useEventListener } from "@vueuse/core";
import type { Ref } from "vue";

const SUPPORTS_CLOSED_BY = typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;

function isOutside(dialog: HTMLDialogElement, event: MouseEvent) {
  const rect = dialog.getBoundingClientRect();
  return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
}

function isOnBackdrop(dialog: HTMLDialogElement | null, event: MouseEvent): dialog is HTMLDialogElement {
  return dialog !== null && event.target === dialog && isOutside(dialog, event);
}

export function useDialogLightDismiss(dialog: Readonly<Ref<HTMLDialogElement | null>>, dismiss: () => void) {
  if (SUPPORTS_CLOSED_BY) {
    return;
  }

  let pressedOnBackdrop = false;

  useEventListener(dialog, "pointerdown", (event: PointerEvent) => {
    pressedOnBackdrop = isOnBackdrop(dialog.value, event);
  });

  useEventListener(dialog, "click", (event: MouseEvent) => {
    const dismissed = pressedOnBackdrop && isOnBackdrop(dialog.value, event);
    pressedOnBackdrop = false;
    if (dismissed) {
      dismiss();
    }
  });
}
