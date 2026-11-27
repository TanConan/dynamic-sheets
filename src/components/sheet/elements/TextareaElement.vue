<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import InlineTemplateEditor from "@/components/sheet/InlineTemplateEditor.vue";
import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId } from "@/components/sheet/sheet-ids";
import CompletionList from "@/components/ui/CompletionList.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import { editableTarget, useTemplateCompletion } from "@/composables/use-template-completion";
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
const completion = useTemplateCompletion(
  () => {
    const element = inlineEditor.value?.element;
    return element === null || element === undefined ? undefined : editableTarget(element);
  },
  { mode: "template", allowDeclarations: true },
);

const isEditing = computed(() => editor.mode === "fill" && editor.isEditing(props.element.id));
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
    <button v-else :id="controlId(element.id)" type="button" class="textarea-element__box" data-scroll-container @click="editor.startEditing(element)">
      <span class="textarea-element__text">
        <RenderedText :parts="script.contentOf(element.id)" :source="source" :raw="editor.mode === 'design'" />
      </span>
    </button>
    <CompletionList
      :id="completion.listId"
      :items="completion.items.value"
      :active-index="completion.activeIndex.value"
      :anchor="completion.anchor.value"
      :label="t('completion.label')"
      @select="completion.accept"
    />
  </div>
</template>

<style lang="scss" scoped>
.textarea-element {
  height: 100%;
}

.textarea-element__box {
  width: 100%;
  height: 100%;
  padding: 0.5mm 1mm;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;
  white-space: pre-wrap;
  overflow: auto;

  &--editing {
    border-color: var(--sheet-primary);
  }
}

button.textarea-element__box {
  @include flex(column, flex-start, stretch);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: text;
}

.textarea-element__text {
  display: block;
}
</style>
