import { visiblePageAreas } from "@/components/sheet/sheet-dom";
import { elementDialogTabs, type ElementType, type SheetElement } from "@/model/elements";
import { useDesignStore, type PageCell } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";

export function useAddElement() {
  const design = useDesignStore();
  const dialogs = useDialogStore();
  const sheetStore = useSheetStore();

  function configure(element: SheetElement | undefined) {
    if (element !== undefined) {
      dialogs.open({ kind: "element", elementId: element.id, tab: elementDialogTabs(element.type)[0] });
    }
  }

  function addInView(type: ElementType) {
    configure(design.addElementInAreas(type, visiblePageAreas(sheetStore.grid.columns, sheetStore.grid.rows)));
  }

  function addAt(type: ElementType, { pageId, position }: PageCell) {
    configure(design.addElement(type, pageId, position));
  }

  function addLabelFor(elementId: string) {
    configure(design.addLabelFor(elementId));
  }

  return { addInView, addAt, addLabelFor };
}
