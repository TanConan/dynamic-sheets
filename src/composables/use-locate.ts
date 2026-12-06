import { nextTick } from "vue";

import { findElementNode } from "@/components/sheet/sheet-dom";
import { highlightIn } from "@/composables/use-highlight";
import type { ElementField } from "@/model/elements";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore, type EditorMode } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

export interface LocateTarget {
  elementId: string;
  field: ElementField;
  caret?: number;
}

export function useLocate() {
  const sheetStore = useSheetStore();
  const dialogs = useDialogStore();
  const editor = useEditorStore();
  const design = useDesignStore();

  async function locate({ elementId, field, caret }: LocateTarget) {
    const element = sheetStore.findElement(elementId);
    if (element === undefined) {
      return;
    }
    dialogs.close();
    if (element.type === "textarea" && field === "content") {
      editor.setMode("fill");
      editor.startEditing(element, caret);
    } else {
      editor.setMode("design");
      await nextTick();
      design.select(elementId);
      dialogs.open({ kind: "element", elementId, focus: { field, caret } });
    }
    await nextTick();
    if (editor.mode === "fill") {
      highlightIn(document, [elementId]);
    } else {
      findElementNode(elementId)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
    }
  }

  async function showElements(elementIds: readonly string[], mode: EditorMode) {
    const shown = elementIds.filter((elementId) => sheetStore.findElement(elementId) !== undefined);
    if (shown.length === 0) {
      return;
    }
    dialogs.close();
    editor.setMode(mode);
    await nextTick();
    if (mode === "design") {
      design.setSelection(shown);
    }
    await nextTick();
    highlightIn(document, shown);
  }

  async function showSheetName() {
    dialogs.close();
    await nextTick();
    highlightIn(document, ["sheetName"]);
  }

  return { locate, showElements, showSheetName };
}
