import { computed, reactive } from "vue";

import type { ElementStyleDefaults } from "@/model/elements";
import type { BuiltInStyleKey } from "@/model/sheet-styles";
import {
  literalValueOf,
  parseStyleSource,
  valuesEqual,
  withStyleEntry,
  withStyleReference,
  withStyleReferences,
  type StylePropertyName,
  type Value,
  type ValueStyle,
} from "@/script";

export type StyleDefaults = ElementStyleDefaults & Pick<ValueStyle, "color" | "background" | "boxBackground" | "marker">;

export interface StyleFieldsSource {
  source: () => string;
  write: (next: string) => void;
  defaults: () => StyleDefaults;
  ownKey?: () => string | undefined;
}

export type StyleToggle = "bold" | "italic" | "underline" | "strikethrough";

const TOGGLES: Readonly<Record<StyleToggle, { key: BuiltInStyleKey; property: StylePropertyName; on: Value; off: Value }>> = {
  bold: { key: "bold", property: "fontWeight", on: "bold", off: "regular" },
  italic: { key: "italic", property: "fontStyle", on: "italic", off: "normal" },
  underline: { key: "underline", property: "underline", on: true, off: false },
  strikethrough: { key: "strike", property: "strikethrough", on: true, off: false },
};

export const TOGGLE_STYLE_KEYS: ReadonlySet<string> = new Set(Object.values(TOGGLES).map((toggle) => toggle.key));

export function useStyleFields({ source, write, defaults, ownKey = () => undefined }: StyleFieldsSource) {
  const parsed = computed(() => parseStyleSource(source()));

  const references = reactive({
    editable: computed(() => parsed.value !== undefined),
    value: computed({
      get: () => parsed.value?.references ?? [],
      set: (keys: readonly string[]) => write(withStyleReferences(source(), keys)),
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
    const fallback = () => (defaults() as Partial<Record<StylePropertyName, Value | readonly string[]>>)[name] as Property | undefined;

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

  function toggle(name: StyleToggle) {
    const { key, property: propertyName, on, off } = TOGGLES[name];
    const own = computed(() => ownKey() === key);
    const literal = property(propertyName, (value: Value): value is Value => value === on || value === off);
    return reactive({
      editable: computed(() => (own.value ? literal.editable : references.editable)),
      value: computed({
        get: () => (own.value ? literal.value === on : references.value.includes(key)),
        set: (next: boolean) => {
          if (own.value) {
            literal.value = next ? on : off;
          } else {
            write(withStyleReference(source(), key, next));
          }
        },
      }),
    });
  }

  return { references, property, toggle };
}
