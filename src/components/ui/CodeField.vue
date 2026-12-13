<script lang="ts" setup>
import { ref, useTemplateRef } from "vue";

import { rangeForOffsets } from "@/components/sheet/text-range";
import FormField from "@/components/ui/FormField.vue";
import { closingBrace, indentLines, lineBreak, type TextReplacement } from "@/script/code-editing";

export interface CodeSegment {
  text: string;
  marks: readonly string[];
}

const props = defineProps<{
  label: string;
  segments: readonly CodeSegment[];
  hint?: string;
  error?: string;
  completing?: boolean;
  autofocus?: boolean;
  caret?: number;
  indented?: boolean;
}>();

const model = defineModel<string>({ required: true });

defineSlots<{
  before?(): unknown;
  after?(): unknown;
  overlay?(): unknown;
}>();

const input = useTemplateRef<HTMLTextAreaElement>("input");
const highlight = useTemplateRef("highlight");
const tabReleased = ref(false);

function apply(replacement: TextReplacement) {
  const control = input.value;
  if (control === null) {
    return;
  }
  control.setSelectionRange(replacement.from, replacement.to);
  if (!document.execCommand("insertText", false, replacement.insert)) {
    control.setRangeText(replacement.insert, replacement.from, replacement.to, "end");
    control.dispatchEvent(new Event("input", { bubbles: true }));
  }
  control.setSelectionRange(replacement.selection.start, replacement.selection.end);
}

function handleKeydown(event: KeyboardEvent) {
  const control = input.value;
  if (control === null || props.completing || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
    return;
  }
  const selection = { start: control.selectionStart, end: control.selectionEnd };
  if (event.key === "Escape") {
    if (!tabReleased.value) {
      event.preventDefault();
      tabReleased.value = true;
    }
  } else if (event.key === "Tab") {
    if (!tabReleased.value) {
      event.preventDefault();
      apply(indentLines(control.value, selection, event.shiftKey));
    }
  } else if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    apply(lineBreak(control.value, selection));
  } else if (event.key === "}") {
    const replacement = closingBrace(control.value, selection);
    if (replacement !== undefined) {
      event.preventDefault();
      apply(replacement);
    }
  }
}

function caretRect(): DOMRect | undefined {
  const control = input.value;
  if (control === null || highlight.value === null) {
    return undefined;
  }
  const caret = control.selectionEnd;
  return rangeForOffsets(highlight.value, caret, caret)?.getClientRects()[0] ?? control.getBoundingClientRect();
}

defineExpose({ control: input, caretRect });
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error">
    <template #default="{ control }">
      <span class="code-field">
        <slot name="before" />
        <span class="code-field__editor" :class="{ 'code-field__editor--indented': indented }">
          <pre ref="highlight" class="code-field__text code-field__highlight" aria-hidden="true"><span
            v-for="(segment, index) in segments"
            :key="index"
            :class="segment.marks.map((mark) => `code-field__mark--${mark}`)"
          >{{ segment.text }}</span>{{ "\n" }}</pre>
          <textarea
            v-bind="control"
            ref="input"
            v-model="model"
            class="code-field__text code-field__input"
            spellcheck="false"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            :data-autofocus="autofocus || undefined"
            :data-caret="autofocus ? caret : undefined"
            @keydown="handleKeydown"
            @focus="tabReleased = false"
          />
          <slot name="overlay" />
        </span>
        <slot name="after" />
      </span>
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
// A code editor: a transparent textarea on top of a colored copy of its text (`segments`, one span per run of marks).
// Both share one grid cell and the same text metrics, so the copy lies exactly behind the typed text and grows with
// it. Optional lines before and after the code (like the signature of a function) sit in the same frame.
.code-field {
  @include control;
  display: flex;
  flex-direction: column;
  padding-block: var(--space-xs);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-base);
  cursor: text;

  &:has(.code-field__input:focus-visible) {
    @include focus-ring(-1px);
    border-color: var(--color-focus-ring);
  }

  &:has(.code-field__input[aria-invalid="true"]) {
    border-color: var(--color-danger);
  }
}

// Positioned, so overlays like the completion list can be placed at the caret. Indented, it sits one level (two
// characters) inside the lines before and after it.
.code-field__editor {
  position: relative;
  display: grid;

  &--indented {
    padding-inline-start: 2ch;
  }
}

.code-field__text {
  grid-area: 1 / 1;
  min-width: 0;
  min-height: calc(var(--control-height) * 3);
  margin: 0;
  padding: 0;
  border: 0;
  font: inherit;
  line-height: inherit;
  letter-spacing: normal;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  tab-size: 2;
}

.code-field__highlight {
  color: var(--color-text);
  pointer-events: none;
}

.code-field__input {
  field-sizing: content;
  overflow: hidden;
  outline: none;
  background: transparent;
  color: transparent;
  caret-color: var(--color-text);
  resize: none;

  &::selection {
    background: var(--color-primary-subtle);
  }
}

// Marks only change colors and decorations: a different weight or style could change the width of the glyphs and move
// the copy away from the typed text.
.code-field__mark--keyword {
  color: var(--color-code-keyword);
}

.code-field__mark--sheet {
  color: var(--color-code-sheet);
}

.code-field__mark--string {
  color: var(--color-code-string);
}

.code-field__mark--number {
  color: var(--color-code-number);
}

.code-field__mark--comment {
  color: var(--color-code-comment);
}

.code-field__mark--error {
  text-decoration: wavy underline var(--color-danger);
  text-decoration-skip-ink: none;
}
</style>
