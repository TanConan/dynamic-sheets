import { useEventListener } from "@vueuse/core";
import { computed, nextTick, ref, shallowRef, useId, watch, watchEffect, type Component } from "vue";
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import { rangeForOffsets } from "@/components/sheet/text-range";
import type { CompletionAnchor, CompletionListItem } from "@/components/ui/CompletionList.vue";
import { complete, type Completion, type CompletionKind, type CompletionMode, type CompletionVariable } from "@/script/completion";
import { formatValue } from "@/script";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconBraces from "~icons/lucide/braces";
import IconList from "~icons/lucide/list";
import IconSlidersHorizontal from "~icons/lucide/sliders-horizontal";
import IconSquareFunction from "~icons/lucide/square-function";
import IconToggleLeft from "~icons/lucide/toggle-left";
import IconVariable from "~icons/lucide/variable";

export interface CompletionTarget {
  element: HTMLElement;
  text(): string;
  caret(): number | undefined;
  replace(from: number, to: number, text: string, caret: number): void;
  caretRect(): DOMRect;
}

export interface TemplateCompletionOptions {
  mode: CompletionMode;
  allowDeclarations: boolean;
}

const IDENTIFIER_CHAR = /^[A-Za-z0-9_]$/;
const CLIPPING_OVERFLOW = /auto|scroll|hidden|clip/;
const CLOSING_KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

const kindIcons: Record<CompletionKind, Component> = {
  expression: IconBraces,
  declaration: IconBraces,
  checkbox: elementIcons.checkbox,
  number: elementIcons.number,
  select: elementIcons.select,
  optionList: IconSlidersHorizontal,
  numberOption: IconSlidersHorizontal,
  variable: IconVariable,
  function: IconSquareFunction,
  boolean: IconToggleLeft,
  option: IconList,
};

export function textControlTarget(element: HTMLInputElement | HTMLTextAreaElement): CompletionTarget {
  return {
    element,
    text: () => element.value,
    caret: () => (element.selectionStart !== null && element.selectionStart === element.selectionEnd ? element.selectionStart : undefined),
    replace(from, to, text, caret) {
      element.setRangeText(text, from, to, "end");
      element.setSelectionRange(from + caret, from + caret);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
    caretRect: () => element.getBoundingClientRect(),
  };
}

export function editableTarget(element: HTMLElement): CompletionTarget {
  const selectedRange = () => {
    const selection = getSelection();
    const range = selection !== null && selection.rangeCount > 0 ? selection.getRangeAt(0) : undefined;
    return range !== undefined && range.collapsed && element.contains(range.startContainer) ? range : undefined;
  };

  return {
    element,
    text: () => element.textContent ?? "",
    caret() {
      const range = selectedRange();
      if (range === undefined) {
        return undefined;
      }
      const before = document.createRange();
      before.selectNodeContents(element);
      before.setEnd(range.startContainer, range.startOffset);
      return before.toString().length;
    },
    replace(from, to, text, caret) {
      if (element.firstChild === null) {
        element.append(document.createTextNode(""));
      }
      const range = rangeForOffsets(element, from, to);
      if (range === undefined) {
        return;
      }
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      element.normalize();
      const caretRange = rangeForOffsets(element, from + caret, from + caret);
      if (caretRange !== undefined) {
        getSelection()?.removeAllRanges();
        getSelection()?.addRange(caretRange);
      }
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
    caretRect: () => selectedRange()?.getClientRects()[0] ?? element.getBoundingClientRect(),
  };
}

export function useTemplateCompletion(target: () => CompletionTarget | undefined, options: TemplateCompletionOptions) {
  const { t } = useI18n();
  const script = useScriptStore();
  const editor = useEditorStore();
  const sheetStore = useSheetStore();
  const listId = useId();

  const completion = shallowRef<Completion>();
  const activeIndex = ref(0);
  const anchor = shallowRef<CompletionAnchor>();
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
            (element.type === "select" || element.type === "radio-group") && element.name === variable.name ? element.options.map((option) => option.key) : [],
          ),
          ...script.choiceKeysOf(variable.name),
        ],
      })),
  );

  const items = computed((): CompletionListItem[] =>
    (completion.value?.items ?? []).map((item, index) => ({
      id: `${listId}-${index}`,
      label: item.label,
      detail: item.detail,
      description: t(`completion.kinds.${item.kind}`),
      icon: kindIcons[item.kind],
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
      { source: current.text(), caret, mode: options.mode, allowDeclarations: options.allowDeclarations, explicit, typed },
      variables.value,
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

  function anchorAt(current: CompletionTarget) {
    const rect = current.caretRect();
    const visible = visibleArea(current.element);
    anchor.value = { left: rect.left, top: rect.top, bottom: rect.bottom, visibleTop: visible.top, visibleBottom: visible.bottom };
  }

  let repositionFrame = 0;

  function scheduleReposition(event?: Event) {
    const scrolledList = event?.target instanceof Element && event.target.id === listId;
    if (completion.value === undefined || repositionFrame !== 0 || scrolledList) {
      return;
    }
    repositionFrame = requestAnimationFrame(() => {
      repositionFrame = 0;
      const current = target();
      if (completion.value !== undefined && current !== undefined) {
        anchorAt(current);
      }
    });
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
    if (item.kind === "expression" || item.kind === "declaration" || item.kind === "optionList") {
      update(item.kind !== "declaration");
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
  useEventListener(document, "scroll", scheduleReposition, { capture: true, passive: true });
  useEventListener(window, "resize", () => scheduleReposition());
  watch(
    () => editor.renderedZoom,
    () => nextTick(() => scheduleReposition()),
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

function visibleArea(element: HTMLElement) {
  let top = 0;
  let bottom = innerHeight;
  for (let ancestor = element.parentElement; ancestor !== null; ancestor = ancestor.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(ancestor);
    if (CLIPPING_OVERFLOW.test(overflowX) || CLIPPING_OVERFLOW.test(overflowY)) {
      const rect = ancestor.getBoundingClientRect();
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
    }
  }
  return { top, bottom };
}
