import { useEventListener } from "@vueuse/core";

import type { Position } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";

const LARGE_STEP = 5;
const TEXT_INPUT_SELECTOR = "input, textarea, select, [contenteditable], [popover]";

export function useDesignShortcuts() {
  const editor = useEditorStore();
  const design = useDesignStore();
  const dialogs = useDialogStore();

  function arrowDelta(event: KeyboardEvent): Position | undefined {
    const step = event.shiftKey ? LARGE_STEP : 1;
    const deltas: Record<string, Position> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    return deltas[event.key];
  }

  useEventListener(window, "keydown", (event: KeyboardEvent) => {
    if (editor.mode !== "design" || event.defaultPrevented || dialogs.current !== null) {
      return;
    }
    if (event.target instanceof Element && event.target.closest(TEXT_INPUT_SELECTOR) !== null) {
      return;
    }

    if (event.key === "Escape") {
      if (design.gesture !== null) {
        design.cancelGesture();
      } else {
        design.clearSelection();
      }
      return;
    }

    if (design.selectedIds.length === 0 || design.gesture !== null) {
      return;
    }

    const delta = arrowDelta(event);
    const command = event.ctrlKey || event.metaKey;
    if (delta !== undefined && !command && !event.altKey) {
      event.preventDefault();
      design.moveSelection(delta);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      design.removeSelection();
    } else if (command && event.key.toLowerCase() === "d") {
      event.preventDefault();
      design.duplicateSelection();
    } else if (event.key === "Enter" && design.singleSelection !== undefined) {
      event.preventDefault();
      dialogs.open({ kind: "element", elementId: design.singleSelection.id });
    }
  });
}
