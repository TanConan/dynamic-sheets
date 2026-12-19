import { computed, shallowRef } from "vue";

import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import type { TemplateTarget } from "@/composables/template-target";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { blockKeyEdit, markupAt, type BlockKey, type Markup, type MarkupAction, type MarkupEdit } from "@/script";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export interface MarkupToolbarOptions {
  allowDeclarations: boolean;
  blocks: boolean;
  hidden: () => boolean;
}

export interface MarkupColorOption {
  key: string;
  color: string;
}

export interface MarkupStyleOption {
  key: string;
  source: string;
  block: boolean;
}

const SHORTCUTS: Readonly<Record<string, string>> = { b: "bold", i: "italic", u: "underline" };

function blockKeyOf(event: KeyboardEvent): BlockKey | undefined {
  if (event.altKey || hasCommandModifier(event)) {
    return undefined;
  }
  switch (event.key) {
    case "Enter":
      return event.shiftKey ? "lineBreak" : "enter";
    case "Backspace":
      return event.shiftKey ? undefined : "backspace";
    case "Delete":
      return event.shiftKey ? undefined : "delete";
    case "Tab":
      return event.shiftKey ? "outdent" : "indent";
    default:
      return undefined;
  }
}

export function useMarkupOptions() {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const { renderedColor } = useRenderedColor();

  const colors = computed((): MarkupColorOption[] => sheetStore.colors.map((color) => ({ key: color.key, color: renderedColor(color) })));
  const styles = computed((): MarkupStyleOption[] =>
    sheetStore.styles.map((style) => ({ key: style.key, source: style.style, block: script.blockStyleKeys.has(style.key) })),
  );
  const tables = computed(() => sheetStore.tables.map((table) => table.key));

  return { colors, styles, tables };
}

export function useMarkupToolbar(target: () => TemplateTarget | undefined, options: MarkupToolbarOptions) {
  const script = useScriptStore();

  const markup = shallowRef<Markup>();

  const state = computed(() => (options.hidden() ? undefined : markup.value?.state));

  function markupOptions() {
    return { allowDeclarations: options.allowDeclarations, blocks: options.blocks, blockStyles: script.blockStyleKeys };
  }

  function currentMarkup() {
    const current = target();
    const selection = current?.selection();
    return current === undefined || selection === undefined ? undefined : { current, markup: markupAt(current.text(), selection, markupOptions()) };
  }

  function write(current: TemplateTarget, { source, selection }: MarkupEdit) {
    current.replace(0, current.text().length, source, 0);
    current.select(selection);
    update();
  }

  function update() {
    markup.value = currentMarkup()?.markup;
  }

  function hide() {
    markup.value = undefined;
  }

  function apply(action: MarkupAction) {
    const found = currentMarkup();
    if (found?.markup === undefined || (found.markup.state.blocked !== undefined && action.kind !== "clear" && action.kind !== "insert")) {
      return;
    }
    write(found.current, found.markup.apply(action));
  }

  function handleBlockKey(event: KeyboardEvent): boolean {
    const key = blockKeyOf(event);
    const current = target();
    const selection = current?.selection();
    if (key === undefined || current === undefined || selection === undefined) {
      return false;
    }
    const edit = blockKeyEdit(current.text(), selection, key, markupOptions());
    if (edit === undefined) {
      return false;
    }
    event.preventDefault();
    write(current, edit);
    return true;
  }

  function handleKeydown(event: KeyboardEvent, sourceMode = false): boolean {
    if (!sourceMode && handleBlockKey(event)) {
      return true;
    }
    const key = SHORTCUTS[event.key.toLowerCase()];
    if (key === undefined || !hasCommandModifier(event) || event.shiftKey || event.altKey) {
      return false;
    }
    event.preventDefault();
    apply({ kind: "style", key });
    return true;
  }

  return { state, apply, update, hide, handleKeydown };
}
