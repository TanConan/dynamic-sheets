import { computed, type WritableComputedRef } from "vue";

import type { ElementPatch, SheetElement } from "@/model/elements";
import { useConfigurationStore } from "@/stores/configuration-store";

export function useElementProperty<Element extends SheetElement, Key extends Exclude<keyof Element, "id" | "type">>(
  element: () => Element,
  key: Key,
): WritableComputedRef<Element[Key]> {
  const configuration = useConfigurationStore();
  return computed({
    get: () => element()[key],
    set: (value) => configuration.updateElement(element().id, { [key]: value } as ElementPatch),
  });
}
