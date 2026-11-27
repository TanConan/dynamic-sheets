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

  function configure(element: SheetElement | undefined) {
    if (element !== undefined) {
      dialogs.open({ kind: "element", elementId: element.id });
    }
  }

  function addInView(type: ElementType) {
    configure(design.addElementInAreas(type, visiblePageAreas(sheetStore.grid.columns, sheetStore.grid.rows)));
  }

  function addAt(type: ElementType, pageId: string, position: Position) {
    configure(design.addElement(type, pageId, position));
  }

  return { addInView, addAt };
}
