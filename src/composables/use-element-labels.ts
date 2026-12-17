import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { labelId } from "@/components/sheet/sheet-ids";
import type { NamedElement } from "@/model/elements";
import { useSheetStore } from "@/stores/sheet-store";

export function useElementLabels(element: MaybeRefOrGetter<NamedElement>) {
  const sheetStore = useSheetStore();

  const labelIds = computed(() => sheetStore.labelsOf(toValue(element).id).map(labelId));

  const fallbackName = computed(() => (labelIds.value.length === 0 ? toValue(element).name : undefined));

  return { labelIds, fallbackName };
}
