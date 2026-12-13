import { useEventListener } from "@vueuse/core";

import { ignoresEditorShortcuts } from "@/components/ui/interactive";
import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import { useElementClipboard } from "@/composables/use-element-clipboard";
import type { Position } from "@/model/layout";
import { insertSourcesOf } from "@/model/sheet-images";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";

const LARGE_STEP = 5;

function carriesFiles(event: DragEvent) {
  return event.dataTransfer?.types.includes("Files") ?? false;
}

function carriesLink(event: DragEvent) {
  return event.dataTransfer?.types.includes("text/uri-list") ?? false;
}

export function useDesignShortcuts() {
  const editor = useEditorStore();
  const design = useDesignStore();
  const dialogs = useDialogStore();
  const clipboard = useElementClipboard();
  let mouse: Position | undefined;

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

  function isDropOnPage(event: DragEvent) {
    return isActiveFor(event) && clipboard.targetAt({ x: event.clientX, y: event.clientY }) !== undefined;
  }

  function isActiveFor(event: Event) {
    return editor.mode === "design" && !event.defaultPrevented && dialogs.current === null && !ignoresEditorShortcuts(event.target);
  }

  function trackMouse(event: PointerEvent) {
    mouse = event.pointerType === "mouse" ? { x: event.clientX, y: event.clientY } : undefined;
  }

  useEventListener(document, "pointermove", trackMouse, { passive: true });
  useEventListener(document, "pointerdown", trackMouse, { passive: true });
  useEventListener(
    document,
    "pointerout",
    (event: PointerEvent) => {
      if (event.relatedTarget === null) {
        mouse = undefined;
      }
    },
    { passive: true },
  );

  useEventListener(document, "paste", (event: ClipboardEvent) => {
    const text = event.clipboardData?.getData("text/plain");
    const sources = insertSourcesOf(event.clipboardData);
    if (!isActiveFor(event) || design.gesture !== null) {
      return;
    }
    const target = mouse === undefined ? undefined : clipboard.targetAt(mouse);
    if (sources.length > 0) {
      event.preventDefault();
      clipboard.pasteImages(sources, target);
    } else if (text !== undefined && clipboard.pasteText(text, target)) {
      event.preventDefault();
    }
  });

  useEventListener(document, "dragover", (event: DragEvent) => {
    if (carriesFiles(event) || (carriesLink(event) && isDropOnPage(event))) {
      event.preventDefault();
    }
  });

  useEventListener(document, "drop", (event: DragEvent) => {
    if (event.defaultPrevented || !(carriesFiles(event) || isDropOnPage(event))) {
      return;
    }
    const sources = insertSourcesOf(event.dataTransfer);
    const target = clipboard.targetAt({ x: event.clientX, y: event.clientY });
    const active = isActiveFor(event) && design.gesture === null;
    event.preventDefault();
    if (active && target !== undefined) {
      clipboard.pasteImages(sources, target);
    }
  });

  useEventListener(window, "keydown", (event: KeyboardEvent) => {
    if (!isActiveFor(event)) {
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
    const command = hasCommandModifier(event);
    if (delta !== undefined && !command && !event.altKey) {
      event.preventDefault();
      design.moveSelection(delta);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      design.removeSelection();
    } else if (command && event.key.toLowerCase() === "d") {
      event.preventDefault();
      design.duplicateSelection();
    } else if (command && event.key.toLowerCase() === "c") {
      event.preventDefault();
      void clipboard.copySelection();
    } else if (command && event.key.toLowerCase() === "x") {
      event.preventDefault();
      void clipboard.cutSelection();
    } else if (command && event.key.toLowerCase() === "g") {
      event.preventDefault();
      if (event.shiftKey) {
        design.ungroupSelection();
      } else {
        design.groupSelection();
      }
    } else if (event.key === "Enter" && design.singleSelection !== undefined) {
      event.preventDefault();
      dialogs.open({ kind: "element", elementId: design.singleSelection.id });
    }
  });
}
