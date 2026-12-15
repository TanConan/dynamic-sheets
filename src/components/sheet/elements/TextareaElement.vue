<script lang="ts" setup>
import { computed, nextTick, useTemplateRef, watch } from "vue";

import RenderedText from "@/components/sheet/RenderedText.vue";
import ScriptInput from "@/components/sheet/ScriptInput.vue";
import { controlId } from "@/components/sheet/sheet-ids";
import { sourceOffsetAt } from "@/components/sheet/text-range";
import { isOnInteractiveControl } from "@/components/ui/interactive";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { insertSourcesOf, type ImageInsertSource } from "@/model/sheet-images";
import { useEditorStore } from "@/stores/editor-store";
import { useImageStore } from "@/stores/image-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"textarea">;
}>();

const editor = useEditorStore();
const images = useImageStore();
const script = useScriptStore();
const sheetStore = useSheetStore();

const { labelIds, fallbackName } = useElementLabels(() => props.element);

const input = useTemplateRef("input");
const display = useTemplateRef("display");

const isEditing = computed(() => editor.mode === "fill" && editor.isEditing(props.element.id));
const isDisabled = computed(() => script.isDisabled(props.element.id));

const source = computed({
  get: () => {
    const value = sheetStore.values[props.element.id];
    return typeof value === "string" ? value : "";
  },
  set: (text) => editor.updateDraft(text),
});

const controlAttrs = computed(() => ({
  id: controlId(props.element.id),
  "aria-labelledby": labelIds.value.length > 0 ? labelIds.value.join(" ") : undefined,
  "aria-label": fallbackName.value || undefined,
}));

function startEditing(caret?: number) {
  if (!isDisabled.value) {
    editor.startEditing(props.element, caret);
  }
}

let pressedOnText = false;

function rememberPress(event: PointerEvent) {
  pressedOnText = !isOnInteractiveControl(event.target);
}

function startEditingOnTextTap(event: MouseEvent) {
  const pressed = pressedOnText;
  pressedOnText = false;
  if (editor.mode === "fill" && pressed && !isOnInteractiveControl(event.target)) {
    startEditing(display.value === null ? undefined : sourceOffsetAt(display.value, { x: event.clientX, y: event.clientY }));
  }
}

watch(isEditing, async (editing) => {
  if (editing) {
    await nextTick();
    const caret = editor.caretOf(props.element.id) ?? source.value.length;
    input.value?.focus({ start: caret, end: caret });
  }
});

function finishUnlessWindowLostFocus() {
  if (document.hasFocus()) {
    editor.finishEditing();
  }
}

function pasteImages(event: ClipboardEvent) {
  const sources = insertSourcesOf(event.clipboardData);
  if (sources.length > 0) {
    event.preventDefault();
    insertImages(sources, input.value?.target()?.selection()?.start);
  }
}

function dropImages(event: DragEvent) {
  const sources = insertSourcesOf(event.dataTransfer);
  if (sources.length > 0) {
    event.preventDefault();
    insertImages(sources, input.value?.offsetAt({ x: event.clientX, y: event.clientY }) ?? input.value?.target()?.selection()?.start);
  }
}

function insertImages(sources: readonly ImageInsertSource[], offset: number | undefined) {
  const length = source.value.length;
  editor.finishEditing();
  images.insertImages(sources, { kind: "textarea", elementId: props.element.id, offset: offset ?? length }, "sheet");
}
</script>

<template>
  <div class="textarea-element">
    <ScriptInput
      v-if="isEditing"
      ref="input"
      v-model="source"
      class="textarea-element__box textarea-element__box--editing"
      mode="template"
      allow-declarations
      multiline
      on-sheet
      :control-attrs="controlAttrs"
      @blur="finishUnlessWindowLostFocus"
      @paste.capture="pasteImages"
      @drop.capture="dropImages"
    />
    <div
      v-else
      :id="controlId(element.id)"
      ref="display"
      class="textarea-element__box textarea-element__box--display"
      :class="{ 'textarea-element__box--disabled': isDisabled }"
      role="textbox"
      aria-multiline="true"
      :aria-disabled="isDisabled || undefined"
      :aria-labelledby="controlAttrs['aria-labelledby']"
      :aria-label="controlAttrs['aria-label']"
      :tabindex="editor.mode === 'fill' && !isDisabled ? 0 : -1"
      data-scroll-container
      @pointerdown="rememberPress"
      @click="startEditingOnTextTap"
      @keydown.enter.space.self.prevent="startEditing()"
    >
      <span class="textarea-element__text">
        <RenderedText
          :parts="script.contentOf(element.id)"
          :source="source"
          :design="editor.mode === 'design'"
          :disabled="isDisabled"
          @control-change="(span, value) => editor.replaceInValue(element.id, span, value)"
          @control-preview="(span, value) => editor.previewInValue(element.id, span, value)"
          @control-cancel="editor.discardPreview"
        />
      </span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.textarea-element {
  height: 100%;
}

.textarea-element__box {
  width: 100%;
  height: 100%;
  @include sheet-control-frame;
}

// No vertical padding: the line height already leaves room above and below the text, like in text elements. With it,
// as many lines as fit into the height by their line height would overflow by a fraction and show a scrollbar.
.textarea-element__box--display {
  @include flex(column, flex-start, stretch);
  padding: 0 1mm;
  white-space: pre-wrap;
  overflow: auto;
  cursor: text;
}

// The editor scrolls itself; its padding lies inside it, so a tap there still places the cursor.
.textarea-element__box--editing {
  --script-editor-padding: 0 1mm;

  @include sheet-control-frame(var(--sheet-primary));

  // On touch screens the page is usually zoomed out; keep the text being edited readable (and stop iOS from auto zooming).
  @media (pointer: coarse) {
    font-size: max(1em, screen-px(16px));
  }
}

// Locked by Enabled when: the text stays fully readable, only the cursor shows that it cannot be edited.
.textarea-element__box--disabled {
  cursor: default;
}

.textarea-element__text {
  display: block;
}
</style>
