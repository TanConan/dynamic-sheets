<script lang="ts" setup>
import { computed } from "vue";

import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId, labelId } from "@/components/sheet/sheet-ids";
import { isLabelable, type ElementOfType, type SheetElement } from "@/model/elements";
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
const labelFor = computed(() => (target.value !== undefined && hasLabelableControl(target.value) ? controlId(target.value.id) : undefined));

function hasLabelableControl(element: SheetElement) {
  return isLabelable(element) && element.type !== "textarea" && !(element.type === "choice" && element.display !== "dropdown");
}

function focusableControlOf(element: SheetElement) {
  const control = document.getElementById(controlId(element.id));
  if (control instanceof HTMLFieldSetElement) {
    return control.querySelector<HTMLInputElement>("input:checked") ?? control.querySelector<HTMLInputElement>("input") ?? undefined;
  }
  return control ?? undefined;
}

function focusTarget(event: MouseEvent) {
  if (editor.mode !== "fill" || target.value === undefined) {
    return;
  }
  if (script.isDisabled(target.value.id)) {
    event.preventDefault();
    return;
  }
  const control = focusableControlOf(target.value);
  if (control === undefined) {
    return;
  }
  event.preventDefault();
  control.focus({ focusVisible: true });
}
</script>

<template>
  <label :id="labelId(element.id)" class="label-element" :for="labelFor" data-scroll-container @click="focusTarget">
    <RenderedText :parts="script.contentOf(element.id)" :source="element.content" :design="editor.mode === 'design'" />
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
