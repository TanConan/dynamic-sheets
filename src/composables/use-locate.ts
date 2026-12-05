import { nextTick } from "vue";

import { findElementNode, pulseElement } from "@/components/sheet/sheet-dom";
import type { ElementField } from "@/model/elements";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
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
    findElementNode(elementId)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
    if (editor.mode === "fill") {
      pulseElement(elementId);
    }
  }

  return { locate };
}
