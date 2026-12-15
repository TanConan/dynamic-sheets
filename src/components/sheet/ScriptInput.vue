<script lang="ts" setup>
import { computed, h, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditorPreviewValue from "@/components/sheet/EditorPreviewValue.vue";
import type { PresentedSegment } from "@/components/sheet/rendered-parts";
import { templatePreview } from "@/components/sheet/template-preview";
import CompletionList from "@/components/ui/CompletionList.vue";
import MarkupToolbar from "@/components/ui/MarkupToolbar.vue";
import ScriptEditor from "@/components/ui/ScriptEditor.vue";
import type { EditorMark, EditorPreview, SourceItems } from "@/components/ui/script-editor-extensions";
import { useMarkupToolbar } from "@/composables/use-markup-toolbar";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { useTemplateCompletion } from "@/composables/use-template-completion";
import { expressionMarks, functionBodyMarks, type ScriptError, type StylePlace } from "@/script";
import type { BodyCompletionContext, CompletionMode } from "@/script/completion";
import { useScriptStore } from "@/stores/script-store";

const props = withDefaults(
  defineProps<{
    mode: CompletionMode;
    allowDeclarations?: boolean;
    stylePlace?: StylePlace;
    body?: () => BodyCompletionContext;
    errors?: readonly ScriptError[];
    multiline?: boolean;
    onSheet?: boolean;
    controlAttrs?: Record<string, string | boolean | undefined>;
  }>(),
  {
    allowDeclarations: false,
    stylePlace: undefined,
    body: undefined,
    errors: () => [],
    multiline: false,
    onSheet: false,
    controlAttrs: undefined,
  },
);

const model = defineModel<string>({ required: true });

const emit = defineEmits<{
  blur: [];
}>();

const { t } = useI18n();
const script = useScriptStore();
const { colorVariables } = useRenderedColor();
const editor = useTemplateRef("editor");
const shownSegments = new Map<string, PresentedSegment>();

const isTemplate = computed(() => props.mode === "template");

const preview = computed(() => {
  if (!isTemplate.value) {
    return undefined;
  }
  const rendered = templatePreview(script.renderSource(model.value, props.allowDeclarations));
  for (const [key, segment] of rendered.segments) {
    shownSegments.set(key, segment);
  }
  return rendered;
});

const marks = computed((): SourceItems<EditorMark> => {
  const source = model.value;
  if (preview.value !== undefined) {
    return { source, items: preview.value.marks };
  }
  const codeMarks = props.mode === "body" ? functionBodyMarks(source, props.errors) : expressionMarks(source);
  return { source, items: codeMarks.map(({ span, mark }) => ({ from: span.start, to: span.end, mark })) };
});

const previews = computed((): SourceItems<EditorPreview> | undefined =>
  preview.value === undefined ? undefined : { source: model.value, items: preview.value.previews },
);

function renderPreview(shown: EditorPreview) {
  const segment = shownSegments.get(shown.key);
  return segment === undefined || shown.empty ? undefined : h(EditorPreviewValue, { segment, compact: !props.multiline });
}

function target() {
  return editor.value?.target();
}

const completion = useTemplateCompletion(target, {
  mode: props.mode,
  allowDeclarations: props.allowDeclarations,
  stylePlace: props.stylePlace,
  body: props.body,
});
const markup = useMarkupToolbar(() => (isTemplate.value ? target() : undefined), {
  allowDeclarations: props.allowDeclarations,
  hidden: () => completion.items.value.length > 0,
});

function handleKey(event: KeyboardEvent) {
  return completion.handleKeydown(event) || markup.handleKeydown(event);
}

function handleBlur() {
  completion.close();
  markup.hide();
  emit("blur");
}

function focus(selection?: { start: number; end: number }) {
  editor.value?.focus(selection);
}

function offsetAt(point: { x: number; y: number }) {
  return editor.value?.offsetAt(point);
}

defineExpose({ target, focus, offsetAt });
</script>

<template>
  <div class="script-input" :class="{ 'script-input--on-sheet': onSheet }" :style="onSheet ? undefined : colorVariables">
    <ScriptEditor
      ref="editor"
      v-model="model"
      class="script-input__editor"
      :multiline="multiline"
      :code="!isTemplate"
      :code-keys="mode === 'body'"
      :marks="marks"
      :previews="previews"
      :render-preview="renderPreview"
      :key-handler="handleKey"
      :control-attrs="controlAttrs"
      @edit="(edit) => (completion.handleEdit(edit), markup.update())"
      @selection-move="markup.update"
      @blur="handleBlur"
    />
    <CompletionList
      :id="completion.listId"
      :items="completion.items.value"
      :active-index="completion.activeIndex.value"
      :anchor="completion.anchor.value"
      :label="t('completion.label')"
      @select="completion.accept"
    />
    <MarkupToolbar v-if="isTemplate" :state="markup.state.value" :anchor="markup.anchor.value" :colors="markup.colors.value" @apply="markup.apply" />
  </div>
</template>

<style lang="scss" scoped>
// A script field (template, expression or function body) with its completion list and markup toolbar, which are
// positioned inside it. Outside the sheet the rendered expressions are drawn in the colors the sheet renders; on the sheet
// they are tinted in its primary color.
.script-input {
  position: relative;
  min-width: 0;
}

.script-input--on-sheet {
  --script-editor-accent: var(--sheet-primary);
}
</style>
