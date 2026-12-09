<script lang="ts" setup>
import { onMounted, useTemplateRef } from "vue";

import { pointOffsetIn, rangeForOffsets, selectionOffsetIn } from "@/components/sheet/text-range";
import { useTemplateHighlights } from "@/composables/use-template-highlights";
import { insertSourcesOf, type ImageInsertSource } from "@/model/sheet-images";
import { useEditorStore } from "@/stores/editor-store";
import { useImageStore } from "@/stores/image-store";

const props = defineProps<{
  elementId: string;
  allowDeclarations: boolean;
}>();

const editor = useEditorStore();
const images = useImageStore();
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

function pasteImages(event: ClipboardEvent) {
  const sources = insertSourcesOf(event.clipboardData);
  if (sources.length > 0 && input.value !== null) {
    event.preventDefault();
    insertImages(sources, selectionOffsetIn(input.value));
  }
}

function dropImages(event: DragEvent) {
  const sources = insertSourcesOf(event.dataTransfer);
  if (sources.length > 0 && input.value !== null) {
    event.preventDefault();
    insertImages(sources, pointOffsetIn(input.value, { x: event.clientX, y: event.clientY }) ?? selectionOffsetIn(input.value));
  }
}

function insertImages(sources: readonly ImageInsertSource[], offset: number | undefined) {
  const text = input.value?.textContent ?? "";
  editor.finishEditing();
  images.insertImages(sources, { kind: "textarea", elementId: props.elementId, offset: offset ?? text.length }, "sheet");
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
    @paste="pasteImages"
    @drop="dropImages"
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

  // A tint like the code parts, no underline: Chrome clips the decorations of a highlight at the bottom of the text, so
  // a line low enough to clear descenders (`@`, `{`, `_`) is cut off, and a higher one runs through them.
  &::highlight(template-error) {
    background-color: color-mix(in oklch, var(--color-danger) 14%, transparent);
    color: var(--color-danger);
  }

  // On touch screens the page is usually zoomed out; keep the text being edited readable (and stop iOS from auto zooming).
  @media (pointer: coarse) {
    font-size: max(0.9em, screen-px(16px));
  }
}
</style>
