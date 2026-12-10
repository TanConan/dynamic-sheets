import { useEventListener } from "@vueuse/core";
import { computed, ref, type Ref } from "vue";

import { useSettingsStore } from "@/stores/settings-store";

const KEYBOARD_STEP = 32;

const KEY_DIRECTIONS: Partial<Record<string, number>> = { ArrowUp: 1, ArrowDown: -1 };

interface ResizeDrag {
  pointerId: number;
  startY: number;
  startHeight: number;
  growth: number;
}

function growthOf(dialog: HTMLElement) {
  return Number.parseFloat(getComputedStyle(dialog).getPropertyValue("--dialog-growth")) || 1;
}

export function useDialogResize(dialog: Readonly<Ref<HTMLElement | null>>, handle: Readonly<Ref<HTMLElement | null>>, heightKey: () => string | undefined) {
  const settings = useSettingsStore();
  const draft = ref<number>();
  let drag: ResizeDrag | undefined;

  const height = computed(() => draft.value ?? settings.dialogHeightOf(heightKey()) ?? undefined);

  function renderedHeight() {
    return dialog.value?.getBoundingClientRect().height ?? 0;
  }

  useEventListener(handle, "pointerdown", (event: PointerEvent) => {
    if (event.button !== 0 || dialog.value === null || handle.value === null) {
      return;
    }
    event.preventDefault();
    handle.value.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, startY: event.clientY, startHeight: renderedHeight(), growth: growthOf(dialog.value) };
  });

  useEventListener(handle, "pointermove", (event: PointerEvent) => {
    if (drag?.pointerId === event.pointerId) {
      draft.value = drag.startHeight + drag.growth * (drag.startY - event.clientY);
    }
  });

  function finish(event: PointerEvent) {
    if (drag?.pointerId !== event.pointerId) {
      return;
    }
    drag = undefined;
    if (draft.value !== undefined) {
      settings.setDialogHeight(renderedHeight(), heightKey());
    }
    draft.value = undefined;
  }

  useEventListener(handle, "pointerup", finish);
  useEventListener(handle, "pointercancel", finish);

  useEventListener(handle, "keydown", (event: KeyboardEvent) => {
    const direction = KEY_DIRECTIONS[event.key];
    if (direction === undefined || dialog.value === null) {
      return;
    }
    event.preventDefault();
    settings.setDialogHeight(renderedHeight() + direction * KEYBOARD_STEP * growthOf(dialog.value), heightKey());
  });

  return { height };
}
