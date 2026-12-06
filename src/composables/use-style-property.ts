import { computed, reactive } from "vue";

import type { SheetElement } from "@/model/elements";
import { literalValueOf, parseMapLiteral, valuesEqual, withMapEntry, type StylePropertyName, type Value } from "@/script";
import { useConfigurationStore } from "@/stores/configuration-store";

export function useStyleProperty<Property extends Value>(
  element: () => SheetElement,
  name: StylePropertyName,
  isProperty: (value: Value) => value is Property,
  defaultValue: () => Property | undefined,
) {
  const configuration = useConfigurationStore();

  const literal = computed(() => {
    const entries = parseMapLiteral(element().style);
    const entry = entries?.get(name);
    if (entries === undefined) {
      return { editable: false } as const;
    }
    const value = literalValueOf(entry);
    return entry === undefined || (value !== undefined && isProperty(value)) ? { editable: true, value } : { editable: false };
  });

  const editable = computed(() => literal.value.editable);

  const value = computed({
    get: () => {
      const current = literal.value.value;
      return current !== undefined && isProperty(current) ? current : defaultValue();
    },
    set: (next: Property | undefined) => {
      const fallback = defaultValue();
      const kept = next === undefined || (fallback !== undefined && valuesEqual(next, fallback)) ? undefined : next;
      configuration.updateElement(element().id, { style: withMapEntry(element().style, name, kept) });
    },
  });

  return reactive({ value, editable });
}
