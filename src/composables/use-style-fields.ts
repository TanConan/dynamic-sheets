import { computed, reactive } from "vue";

import type { ElementStyleDefaults } from "@/model/elements";
import {
  literalValueOf,
  parseStyleSource,
  valuesEqual,
  withStyleBase,
  withStyleEntry,
  type ReferenceValue,
  type StylePropertyName,
  type Value,
} from "@/script";

export type StyleDefaults = ElementStyleDefaults & { color?: ReferenceValue; background?: ReferenceValue; boxBackground?: ReferenceValue };

export interface StyleFieldsSource {
  source: () => string;
  write: (next: string) => void;
  defaults: () => StyleDefaults;
}

export function useStyleFields({ source, write, defaults }: StyleFieldsSource) {
  const parsed = computed(() => parseStyleSource(source()));

  const namedStyle = reactive({
    editable: computed(() => parsed.value !== undefined),
    value: computed({
      get: () => parsed.value?.base ?? "",
      set: (key: string) => write(withStyleBase(source(), key === "" ? undefined : key)),
    }),
  });

  function property<Property extends Value>(name: StylePropertyName, isProperty: (value: Value) => value is Property) {
    const literal = computed(() => {
      const entries = parsed.value?.entries;
      if (entries === undefined) {
        return { editable: false } as const;
      }
      const entry = entries.get(name);
      const value = literalValueOf(entry);
      return entry === undefined || (value !== undefined && isProperty(value)) ? { editable: true, value } : { editable: false };
    });
    const fallback = () => defaults()[name] as Property | undefined;

    return reactive({
      editable: computed(() => literal.value.editable),
      value: computed({
        get: () => {
          const current = literal.value.value;
          return current !== undefined && isProperty(current) ? current : fallback();
        },
        set: (next: Property | undefined) => {
          const base = fallback();
          const kept = next === undefined || (base !== undefined && valuesEqual(next, base)) ? undefined : next;
          write(withStyleEntry(source(), name, kept));
        },
      }),
    });
  }

  return { namedStyle, property };
}
