<script lang="ts" setup>
import { computed, nextTick, useTemplateRef, watch } from "vue";

import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId } from "@/components/sheet/sheet-ids";
import { useElementLabels } from "@/composables/use-element-labels";
import { useTemplateHighlights } from "@/composables/use-template-highlights";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"textarea">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
const sheetStore = useSheetStore();

const input = useTemplateRef("input");
const display = useTemplateRef("display");

const { labelIds, fallbackName } = useElementLabels(() => props.element);
const highlights = useTemplateHighlights(input, { allowDeclarations: true });

const isEditing = computed(() => editor.mode === "fill" && editor.isEditing(props.element.id));
const source = computed(() => {
  const value = sheetStore.values[props.element.id];
  return typeof value === "string" ? value : "";
});

async function startEditing() {
  editor.startEditing(props.element);
  await nextTick();
  if (input.value === null) {
    return;
  }
  input.value.focus();
  placeCaretAtEnd(input.value);
  input.value.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function handleInput() {
  editor.updateDraft(props.element.id, input.value?.textContent ?? "");
  highlights.update();
}

function placeCaretAtEnd(element: HTMLElement) {
  const selection = getSelection();
  selection?.selectAllChildren(element);
  selection?.collapseToEnd();
}

async function save() {
  editor.saveEditing(props.element.id);
  await returnFocus();
}

async function discard() {
  editor.discardEditing(props.element.id);
  await returnFocus();
}

async function returnFocus() {
  await nextTick();
  display.value?.focus({ preventScroll: true });
}

function finishIfUnchanged(event: FocusEvent) {
  if (event.relatedTarget instanceof Element && event.relatedTarget.closest("[data-editing-actions]") !== null) {
    return;
  }
  editor.finishEditingIfUnchanged(props.element.id);
}

watch(
  input,
  (element) => {
    if (element === null) {
      highlights.clear();
      return;
    }
    element.textContent = editor.draftOf(props.element.id);
    highlights.update();
  },
  { flush: "post" },
);
</script>

<template>
  <div class="textarea-element">
    <div
      v-if="isEditing"
      :id="controlId(element.id)"
      ref="input"
      class="textarea-element__input"
      contenteditable="plaintext-only"
      role="textbox"
      aria-multiline="true"
      spellcheck="false"
      :aria-labelledby="labelIds.length > 0 ? labelIds.join(' ') : undefined"
      :aria-label="fallbackName || undefined"
      @input="handleInput"
      @focus="editor.activateEditing(element.id)"
      @blur="finishIfUnchanged"
      @keydown.esc.prevent="discard"
      @keydown.ctrl.enter.prevent="save"
      @keydown.meta.enter.prevent="save"
    />
    <button v-else :id="controlId(element.id)" ref="display" type="button" class="textarea-element__display" @click="startEditing">
      <span class="textarea-element__text">
        <RenderedText :parts="script.contentOf(element.id)" :source="source" :raw="editor.mode === 'design'" />
      </span>
    </button>
  </div>
</template>

<style lang="scss" scoped>
.textarea-element {
  height: 100%;
}

.textarea-element__display,
.textarea-element__input {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0.5mm 1mm;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  white-space: pre-wrap;
  overflow: auto;
}

.textarea-element__display {
  @include flex(column, flex-start, stretch);
  cursor: text;
}

.textarea-element__text {
  display: block;
}

.textarea-element__input {
  border-color: var(--sheet-primary);
  outline: none;
  font-family: var(--font-family-mono);
  font-size: 0.9em;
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
