import { visiblePageAreas } from "@/components/sheet/sheet-dom";
import type { ElementType, SheetElement } from "@/model/elements";
import type { Position } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";

export function useAddElement() {
  const design = useDesignStore();
  const dialogs = useDialogStore();
  const sheetStore = useSheetStore();

  function configure(element: SheetElement | undefined, before: string) {
    if (element !== undefined) {
      dialogs.open({ kind: "element", elementId: element.id }, before);
    }
  }

  function addInView(type: ElementType) {
    const before = sheetStore.snapshot();
    configure(design.addElementInAreas(type, visiblePageAreas(sheetStore.grid.columns, sheetStore.grid.rows)), before);
  }

  function addAt(type: ElementType, pageId: string, position: Position) {
    const before = sheetStore.snapshot();
    configure(design.addElement(type, pageId, position), before);
  }

  return { addInView, addAt };
}
