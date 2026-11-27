import { computed, type WritableComputedRef } from "vue";

import type { ElementPatch, SheetElement } from "@/model/elements";
import { useSheetStore } from "@/stores/sheet-store";

export function useElementProperty<Element extends SheetElement, Key extends Exclude<keyof Element, "id" | "type">>(
  element: () => Element,
  key: Key,
): WritableComputedRef<Element[Key]> {
  const sheetStore = useSheetStore();
  return computed({
    get: () => element()[key],
    set: (value) => sheetStore.updateElement(element().id, { [key]: value } as ElementPatch),
  });
}
