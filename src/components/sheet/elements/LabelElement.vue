<script lang="ts" setup>
import { computed } from "vue";

import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId, labelId } from "@/components/sheet/sheet-ids";
import type { ElementOfType, ElementType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"label">;
}>();

const LABELABLE_TYPES: readonly ElementType[] = ["textarea", "number", "checkbox", "select"];

const editor = useEditorStore();
const script = useScriptStore();
const sheetStore = useSheetStore();

const labelFor = computed(() => {
  const target = props.element.for === null ? undefined : sheetStore.findElement(props.element.for);
  return target !== undefined && LABELABLE_TYPES.includes(target.type) ? controlId(target.id) : undefined;
});
</script>

<template>
  <label :id="labelId(element.id)" class="label-element" :for="labelFor">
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
