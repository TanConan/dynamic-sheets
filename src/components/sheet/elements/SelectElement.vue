<script lang="ts" setup>
import { computed } from "vue";

import { renderedPartsToText } from "@/components/sheet/rendered-parts";
import { controlId } from "@/components/sheet/sheet-ids";
import ListboxSelect, { type ListboxOption } from "@/components/ui/ListboxSelect.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: ElementOfType<"select">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
const { fallbackName } = useElementLabels(() => props.element);

const options = computed((): ListboxOption[] => {
  const labels = script.optionLabelsOf(props.element.id).map(renderedPartsToText);
  return props.element.options.map((option, index) => ({ value: option.key, label: labels[index] ?? option.key }));
});

const value = computed({
  get: () => String(script.valueOf(props.element.id) ?? ""),
  set: (next: string) => editor.setValue(props.element.id, next),
});
</script>

<template>
  <ListboxSelect
    :id="controlId(element.id)"
    v-model="value"
    class="select-element"
    variant="sheet"
    :options="options"
    :disabled="element.options.length === 0"
    :aria-label="fallbackName"
  />
</template>

<style lang="scss" scoped>
.select-element {
  --listbox-select-padding: 0 1mm;
  --listbox-select-align: var(--text-align, start);
  display: flex;
  width: 100%;
  height: 100%;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;
}
</style>
