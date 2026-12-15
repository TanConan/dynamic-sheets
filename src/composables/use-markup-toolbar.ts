import { computed, shallowRef } from "vue";

import { anchorAfterRender, type FloatingAnchor } from "@/components/ui/floating-position";
import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import type { TemplateTarget } from "@/composables/template-target";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { markupAt, type Markup, type MarkupAction, type MarkupToggle } from "@/script";
import { useSheetStore } from "@/stores/sheet-store";

export interface MarkupToolbarOptions {
  allowDeclarations: boolean;
  hidden: () => boolean;
}

export interface MarkupColorOption {
  key: string;
  color: string;
}

const SHORTCUTS: Record<string, MarkupToggle> = { b: "fontWeight", i: "fontStyle" };

export function useMarkupToolbar(target: () => TemplateTarget | undefined, options: MarkupToolbarOptions) {
  const sheetStore = useSheetStore();
  const { renderedColor } = useRenderedColor();

  const markup = shallowRef<Markup>();
  const anchor = shallowRef<FloatingAnchor>();

  const state = computed(() => (options.hidden() ? undefined : markup.value?.state));
  const visibleAnchor = computed(() => (state.value === undefined ? undefined : anchor.value));
  const colors = computed((): MarkupColorOption[] => sheetStore.colors.map((color) => ({ key: color.key, color: renderedColor(color) })));

  function currentMarkup() {
    const current = target();
    const selection = current?.selection();
    return current === undefined || selection === undefined
      ? undefined
      : { current, markup: markupAt(current.text(), selection, { allowDeclarations: options.allowDeclarations }) };
  }

  async function update() {
    const found = currentMarkup();
    markup.value = found?.markup;
    if (found?.markup === undefined) {
      anchor.value = undefined;
      return;
    }
    const placed = await anchorAfterRender(found.current.selectionRect);
    if (markup.value === found.markup) {
      anchor.value = placed;
    }
  }

  function hide() {
    markup.value = undefined;
    anchor.value = undefined;
  }

  function apply(action: MarkupAction) {
    const found = currentMarkup();
    if (found?.markup === undefined || (found.markup.state.blocked !== undefined && action.kind !== "clear")) {
      return;
    }
    const { source, selection } = found.markup.apply(action);
    const length = found.current.text().length;
    found.current.replace(0, length, source, 0);
    found.current.select(selection);
    void update();
  }

  function handleKeydown(event: KeyboardEvent): boolean {
    const property = SHORTCUTS[event.key.toLowerCase()];
    if (property === undefined || !hasCommandModifier(event) || event.shiftKey || event.altKey) {
      return false;
    }
    event.preventDefault();
    apply({ kind: "toggle", property });
    return true;
  }

  return { state, anchor: visibleAnchor, colors, apply, update, hide, handleKeydown };
}
