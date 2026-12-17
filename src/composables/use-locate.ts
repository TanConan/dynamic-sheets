import { nextTick } from "vue";

import { findElementNode } from "@/components/sheet/sheet-dom";
import { highlightIn } from "@/composables/use-highlight";
import type { ElementField } from "@/model/elements";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore, type EditorMode } from "@/stores/editor-store";
import { useFunctionStore } from "@/stores/function-store";
import { useGroupStore } from "@/stores/group-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useStyleStore } from "@/stores/style-store";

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
  const script = useScriptStore();
  const groups = useGroupStore();
  const functions = useFunctionStore();
  const styles = useStyleStore();

  function showInDesign(elementIds: readonly string[]) {
    editor.setMode("design");
    if (elementIds.some((elementId) => script.isHidden(elementId))) {
      design.setShowHidden(true);
    }
  }

  async function locate({ elementId, field, caret }: LocateTarget) {
    const element = sheetStore.findElement(elementId);
    if (element === undefined) {
      return;
    }
    dialogs.close();
    const editsValue = element.type === "textarea" && field === "content";
    if (editsValue && !script.isHidden(elementId)) {
      editor.setMode("fill");
      editor.startEditing(element, caret);
    } else {
      showInDesign([elementId]);
      await nextTick();
      design.select(elementId);
      if (!editsValue && field !== "group") {
        dialogs.open({ kind: "element", elementId, focus: { field, caret } });
      }
    }
    await nextTick();
    if (editor.mode === "fill" || dialogs.current === null) {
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
    if (mode === "design" || shown.some((elementId) => script.isHidden(elementId))) {
      showInDesign(shown);
    } else {
      editor.setMode(mode);
    }
    await nextTick();
    if (editor.mode === "design") {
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

  function locateGroup(groupKey: string) {
    dialogs.open({ kind: "resources", tab: "groups", highlight: [groupKey] });
    groups.edit(groupKey, "resources");
  }

  function locateFunction(name: string, caret?: number) {
    dialogs.open({ kind: "resources", tab: "functions", highlight: [name] });
    functions.edit(name, caret);
  }

  function locateStyle(key: string, caret?: number) {
    dialogs.open({ kind: "resources", tab: "styles", highlight: [key] });
    styles.edit(key, caret);
  }

  return { locate, locateGroup, locateFunction, locateStyle, showElements, showSheetName };
}
