<script lang="ts" setup>
import { computed } from "vue";

import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId, labelId } from "@/components/sheet/sheet-ids";
import { isLabelable, type ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"label">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
const sheetStore = useSheetStore();

const target = computed(() => (props.element.for === null ? undefined : sheetStore.findElement(props.element.for)));
const labelFor = computed(() =>
  target.value !== undefined && isLabelable(target.value) && target.value.type !== "textarea" ? controlId(target.value.id) : undefined,
);

function editTargetTextarea() {
  if (editor.mode === "fill" && target.value?.type === "textarea") {
    editor.startEditing(target.value);
  }
}
</script>

<template>
  <label :id="labelId(element.id)" class="label-element" :for="labelFor" data-scroll-container @click="editTargetTextarea">
    <RenderedText :parts="script.contentOf(element.id)" :source="element.content" :raw="editor.mode === 'design'" />
  </label>
</template>

<style lang="scss" scoped>
.label-element {
  display: block;
  align-content: center;
  height: 100%;
  overflow: auto;
  white-space: pre-wrap;
}
</style>
