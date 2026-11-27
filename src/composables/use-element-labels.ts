import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { labelId } from "@/components/sheet/sheet-ids";
import type { NamedElement } from "@/model/elements";
import { useSheetStore } from "@/stores/sheet-store";

export function useElementLabels(element: MaybeRefOrGetter<NamedElement>) {
  const sheetStore = useSheetStore();

  const labelIds = computed(() => {
    const target = toValue(element).id;
    return sheetStore.elements.flatMap((candidate) => (candidate.type === "label" && candidate.for === target ? [labelId(candidate.id)] : []));
  });

  const fallbackName = computed(() => (labelIds.value.length === 0 ? toValue(element).name : undefined));

  return { labelIds, fallbackName };
}
