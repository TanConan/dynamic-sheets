<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import InlineTemplateEditor from "@/components/sheet/InlineTemplateEditor.vue";
import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId } from "@/components/sheet/sheet-ids";
import CompletionList from "@/components/ui/CompletionList.vue";
import { isOnInteractiveControl } from "@/components/ui/interactive";
import MarkupToolbar from "@/components/ui/MarkupToolbar.vue";
import { editableTarget } from "@/composables/template-target";
import { useElementLabels } from "@/composables/use-element-labels";
import { useMarkupToolbar } from "@/composables/use-markup-toolbar";
import { useTemplateCompletion } from "@/composables/use-template-completion";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"textarea">;
}>();

const { t } = useI18n();
const editor = useEditorStore();
const script = useScriptStore();
const sheetStore = useSheetStore();

const { labelIds, fallbackName } = useElementLabels(() => props.element);

const inlineEditor = useTemplateRef("inlineEditor");
function target() {
  const element = inlineEditor.value?.element;
  return element === null || element === undefined ? undefined : editableTarget(element);
}

const completion = useTemplateCompletion(target, { mode: "template", allowDeclarations: true });
const markup = useMarkupToolbar(target, { allowDeclarations: true, hidden: () => completion.items.value.length > 0 });

const isEditing = computed(() => editor.mode === "fill" && editor.isEditing(props.element.id));
const isDisabled = computed(() => script.isDisabled(props.element.id));

function startEditing() {
  if (!isDisabled.value) {
    editor.startEditing(props.element);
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
    startEditing();
  }
}

const source = computed(() => {
  const value = sheetStore.values[props.element.id];
  return typeof value === "string" ? value : "";
});
</script>

<template>
  <div class="textarea-element">
    <InlineTemplateEditor
      v-if="isEditing"
      :id="controlId(element.id)"
      ref="inlineEditor"
      class="textarea-element__box textarea-element__box--editing"
      :element-id="element.id"
      allow-declarations
      :aria-labelledby="labelIds.length > 0 ? labelIds.join(' ') : undefined"
      :aria-label="fallbackName || undefined"
    />
    <div
      v-else
      :id="controlId(element.id)"
      class="textarea-element__box textarea-element__box--display"
      :class="{ 'textarea-element__box--disabled': isDisabled }"
      role="textbox"
      aria-multiline="true"
      :aria-disabled="isDisabled || undefined"
      :aria-labelledby="labelIds.length > 0 ? labelIds.join(' ') : undefined"
      :aria-label="fallbackName || undefined"
      :tabindex="editor.mode === 'fill' && !isDisabled ? 0 : -1"
      data-scroll-container
      @pointerdown="rememberPress"
      @click="startEditingOnTextTap"
      @keydown.enter.space.self.prevent="startEditing"
    >
      <span class="textarea-element__text">
        <RenderedText
          :parts="script.contentOf(element.id)"
          :source="source"
          :raw="editor.mode === 'design'"
          :disabled="isDisabled"
          @control-change="(span, value) => editor.replaceInValue(element.id, span, value)"
          @control-preview="(span, value) => editor.previewInValue(element.id, span, value)"
          @control-cancel="editor.discardPreview"
        />
      </span>
    </div>
    <CompletionList
      :id="completion.listId"
      :items="completion.items.value"
      :active-index="completion.activeIndex.value"
      :anchor="completion.anchor.value"
      :label="t('completion.label')"
      @select="completion.accept"
    />
    <MarkupToolbar v-if="isEditing" :state="markup.state.value" :anchor="markup.anchor.value" :colors="markup.colors.value" @apply="markup.apply" />
  </div>
</template>

<style lang="scss" scoped>
// The completion list is positioned inside this element.
.textarea-element {
  position: relative;
  height: 100%;
}

// No vertical padding: the line height already leaves room above and below the text, like in text elements. With it,
// as many lines as fit into the height by their line height would overflow by a fraction and show a scrollbar.
.textarea-element__box {
  width: 100%;
  height: 100%;
  @include sheet-control-frame;
  padding: 0 1mm;
  white-space: pre-wrap;
  overflow: auto;

  &--editing {
    @include sheet-control-frame(var(--sheet-primary));
  }
}

.textarea-element__box--display {
  @include flex(column, flex-start, stretch);
  cursor: text;
}

// Locked by Enabled when: the text stays fully readable, only the cursor shows that it cannot be edited.
.textarea-element__box--disabled {
  cursor: default;
}

.textarea-element__text {
  display: block;
}
</style>
