import { useEventListener } from "@vueuse/core";
import { computed, ref, shallowRef, useId, watch, watchEffect, type Component } from "vue";
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import type { CompletionListItem } from "@/components/ui/CompletionList.vue";
import type { FloatingAnchor } from "@/components/ui/floating-position";
import { useRenderedColor } from "@/composables/use-rendered-color";
import type { TemplateTarget } from "@/composables/template-target";
import { BUILT_IN_ICONS } from "@/model/built-in-icons";
import { complete, type Completion, type CompletionKind, type CompletionMode, type CompletionResources, type CompletionVariable } from "@/script/completion";
import { formatValue, type StylePlace } from "@/script";
import { useIconStore } from "@/stores/icon-store";
import { useImageStore } from "@/stores/image-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconBraces from "~icons/lucide/braces";
import IconKey from "~icons/lucide/key-round";
import IconLayoutTemplate from "~icons/lucide/layout-template";
import IconHash from "~icons/lucide/hash";
import IconList from "~icons/lucide/list";
import IconPaintbrush from "~icons/lucide/paintbrush";
import IconPalette from "~icons/lucide/palette";
import IconImage from "~icons/lucide/image";
import IconScaling from "~icons/lucide/scaling";
import IconShapes from "~icons/lucide/shapes";
import IconSlidersHorizontal from "~icons/lucide/sliders-horizontal";
import IconSquareFunction from "~icons/lucide/square-function";
import IconToggleLeft from "~icons/lucide/toggle-left";
import IconVariable from "~icons/lucide/variable";

export interface TemplateCompletionOptions {
  mode: CompletionMode;
  allowDeclarations: boolean;
  stylePlace?: StylePlace;
}

const IDENTIFIER_CHAR = /^[A-Za-z0-9_]$/;
const CLOSING_KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

const kindIcons: Record<CompletionKind, Component> = {
  expression: IconBraces,
  declaration: IconBraces,
  checkbox: elementIcons.checkbox,
  number: elementIcons.number,
  choice: elementIcons.choice,
  optionList: IconSlidersHorizontal,
  numberOption: IconSlidersHorizontal,
  checkboxOption: IconSlidersHorizontal,
  choiceOption: IconSlidersHorizontal,
  valueOption: IconSlidersHorizontal,
  styleProperty: IconPaintbrush,
  styleValue: IconPaintbrush,
  resourceTab: IconHash,
  color: IconPalette,
  icon: IconShapes,
  image: IconImage,
  display: IconLayoutTemplate,
  fit: IconScaling,
  variable: IconVariable,
  function: IconSquareFunction,
  boolean: IconToggleLeft,
  option: IconList,
  key: IconKey,
};

export function useTemplateCompletion(target: () => TemplateTarget | undefined, options: TemplateCompletionOptions) {
  const { t } = useI18n();
  const script = useScriptStore();
  const sheetStore = useSheetStore();
  const icons = useIconStore();
  const images = useImageStore();
  const { renderedColor } = useRenderedColor();
  const listId = useId();

  const completion = shallowRef<Completion>();
  const activeIndex = ref(0);
  const anchor = shallowRef<FloatingAnchor>();
  let explicitSession = false;
  let applying = false;

  const variables = computed((): CompletionVariable[] =>
    script.variables
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .map((variable) => ({
        name: variable.name,
        detail: variable.result.ok ? formatValue(variable.result.value) : "?",
        options: [
          ...sheetStore.elements.flatMap((element) =>
            element.type === "choice" && element.name === variable.name ? element.options.map((option) => option.key) : [],
          ),
          ...script.choiceKeysOf(variable.name),
        ],
        ...(variable.result.ok ? { value: variable.result.value } : {}),
      })),
  );

  const resources = computed((): CompletionResources => ({
    color: sheetStore.colors.map((color) => ({ key: color.key, preview: { kind: "color", color: renderedColor(color) } })),
    icon: [...sheetStore.icons, ...BUILT_IN_ICONS].map((icon) => ({ key: icon.key, preview: { kind: "icon", image: icons.imageOf(icon.key) ?? "none" } })),
    image: sheetStore.images.map((image) => {
      const url = images.urlOf(image.key);
      return { key: image.key, ...(url === undefined ? {} : { preview: { kind: "image", url } }) };
    }),
  }));

  const items = computed((): CompletionListItem[] =>
    (completion.value?.items ?? []).map((item, index) => ({
      id: `${listId}-${index}`,
      label: item.label,
      detail: item.detail,
      description: t(`completion.kinds.${item.kind}`),
      icon: kindIcons[item.kind],
      preview: item.preview,
    })),
  );

  function update(explicit: boolean, typed?: string | null) {
    const current = target();
    const caret = current?.caret();
    if (current === undefined || caret === undefined) {
      close();
      return;
    }
    const next = complete(
      { source: current.text(), caret, mode: options.mode, allowDeclarations: options.allowDeclarations, stylePlace: options.stylePlace, explicit, typed },
      variables.value,
      resources.value,
    );
    if (next === undefined) {
      close();
      return;
    }
    explicitSession = explicit;
    completion.value = next;
    activeIndex.value = 0;
    anchorAt(current);
  }

  function anchorAt(current: TemplateTarget) {
    const rect = current.caretRect();
    anchor.value = { left: rect.left, top: rect.top, bottom: rect.bottom };
  }

  function close() {
    completion.value = undefined;
    anchor.value = undefined;
    explicitSession = false;
  }

  function accept(index = activeIndex.value) {
    const current = target();
    const item = completion.value?.items[index];
    if (current === undefined || completion.value === undefined || item === undefined) {
      return;
    }
    applying = true;
    current.replace(completion.value.from, completion.value.to, item.insert, item.caret);
    applying = false;
    close();
    if (item.reopen) {
      update(true);
    }
  }

  function charBeforeCaret() {
    const current = target();
    const caret = current?.caret();
    return current === undefined || caret === undefined ? null : current.text().charAt(caret - 1);
  }

  function handleInput(event: Event) {
    if (applying) {
      return;
    }
    const typed = event instanceof InputEvent && event.data !== null ? event.data.slice(-1) : null;
    const deleting = event instanceof InputEvent && event.inputType.startsWith("delete");
    if (deleting) {
      if (completion.value === undefined) {
        return;
      }
      update(explicitSession, charBeforeCaret());
    } else if (explicitSession && typed !== null && IDENTIFIER_CHAR.test(typed)) {
      update(true, typed);
    } else {
      update(false, typed);
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.ctrlKey && event.code === "Space") {
      event.preventDefault();
      update(true);
      return;
    }
    const count = completion.value?.items.length ?? 0;
    if (count === 0) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      activeIndex.value = (activeIndex.value + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
    } else if (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) {
      event.preventDefault();
      accept();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (CLOSING_KEYS.has(event.key)) {
      close();
    }
  }

  const element = () => target()?.element;
  useEventListener(element, "input", handleInput);
  useEventListener(element, "keydown", handleKeydown);
  useEventListener(document, "focusout", (event: FocusEvent) => {
    if (event.target === element()) {
      close();
    }
  });
  useEventListener(
    document,
    "pointerdown",
    (event: PointerEvent) => {
      const current = element();
      if (current !== undefined && event.target instanceof Node && current.contains(event.target)) {
        close();
      }
    },
    { capture: true },
  );

  watch(element, (current) => {
    if (current === undefined) {
      close();
    }
  });

  watchEffect(() => {
    const current = element();
    if (current === undefined) {
      return;
    }
    const open = items.value.length > 0;
    current.setAttribute("aria-autocomplete", "list");
    current.setAttribute("aria-controls", listId);
    current.setAttribute("aria-expanded", String(open));
    const active = items.value[activeIndex.value];
    if (open && active !== undefined) {
      current.setAttribute("aria-activedescendant", active.id);
    } else {
      current.removeAttribute("aria-activedescendant");
    }
  });

  return { listId, items, activeIndex, anchor, accept, close };
}
