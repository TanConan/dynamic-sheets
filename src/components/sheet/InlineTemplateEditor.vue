<script lang="ts" setup>
import { onMounted, useTemplateRef } from "vue";

import { rangeForOffsets } from "@/components/sheet/text-range";
import { useTemplateHighlights } from "@/composables/use-template-highlights";
import { useEditorStore } from "@/stores/editor-store";

const props = defineProps<{
  elementId: string;
  allowDeclarations: boolean;
}>();

const editor = useEditorStore();
const input = useTemplateRef("input");
const highlights = useTemplateHighlights(input, { allowDeclarations: props.allowDeclarations });

function handleInput() {
  editor.updateDraft(input.value?.textContent ?? "");
  highlights.update();
}

function finishUnlessWindowLostFocus() {
  if (document.hasFocus()) {
    editor.finishEditing();
  }
}

defineExpose({ element: input });

onMounted(() => {
  const element = input.value;
  if (element === null) {
    return;
  }
  element.textContent = editor.draftOf(props.elementId);
  highlights.update();
  element.focus();
  placeCaret(element, editor.caretOf(props.elementId));
  element.scrollIntoView({ block: "nearest", inline: "nearest" });
});

function placeCaret(element: HTMLElement, offset: number | undefined) {
  const selection = getSelection();
  const range = offset === undefined ? undefined : rangeForOffsets(element, offset, offset);
  if (selection === null || range === undefined) {
    selection?.selectAllChildren(element);
    selection?.collapseToEnd();
    return;
  }
  selection.removeAllRanges();
  selection.addRange(range);
  scrollCaretIntoView(element, range);
}

function scrollCaretIntoView(element: HTMLElement, range: Range) {
  const caret = range.getClientRects()[0];
  const box = element.getBoundingClientRect();
  if (caret !== undefined && (caret.top < box.top || caret.bottom > box.bottom)) {
    element.scrollTop += (caret.top - box.top - box.height / 2) / editor.renderedZoom;
  }
}
</script>

<template>
  <div
    ref="input"
    class="inline-template-editor"
    contenteditable="plaintext-only"
    role="textbox"
    aria-multiline="true"
    spellcheck="false"
    @input="handleInput"
    @blur="finishUnlessWindowLostFocus"
  />
</template>

<style lang="scss" scoped>
.inline-template-editor {
  display: block;
  width: 100%;
  height: 100%;
  overflow: auto;
  outline: none;
  color: inherit;
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  text-align: inherit;
  white-space: pre-wrap;
  cursor: text;

  &::highlight(template-code) {
    background-color: color-mix(in oklch, var(--sheet-primary) 12%, transparent);
    color: var(--sheet-primary);
  }

  &::highlight(template-error) {
    color: var(--color-danger);
    text-decoration: underline wavy var(--color-danger);
  }

  // On touch screens the page is usually zoomed out; keep the text being edited readable (and stop iOS from auto zooming).
  @media (pointer: coarse) {
    font-size: max(0.9em, calc(16px / var(--sheet-zoom, 1)));
  }
}
</style>
