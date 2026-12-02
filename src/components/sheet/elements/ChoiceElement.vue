<script lang="ts" setup>
import { computed } from "vue";

import { renderedPartsToText } from "@/components/sheet/rendered-parts";
import { controlId } from "@/components/sheet/sheet-ids";
import type { ListboxOption } from "@/components/ui/ListboxSelect.vue";
import SheetChoice from "@/components/ui/SheetChoice.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: ElementOfType<"choice">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
const { labelIds, fallbackName } = useElementLabels(() => props.element);

const options = computed((): ListboxOption[] => {
  const labels = script.optionLabelsOf(props.element.id).map(renderedPartsToText);
  return props.element.options.map((option, index) => ({ value: option.key, label: labels[index] ?? option.key }));
});

const value = computed(() => String(script.valueOf(props.element.id) ?? ""));
</script>

<template>
  <SheetChoice
    :id="controlId(element.id)"
    class="choice-element"
    :class="`choice-element--${element.display}`"
    :value="value"
    :options="options"
    :display="element.display"
    :orientation="element.orientation"
    :label="fallbackName"
    :aria-labelledby="labelIds.length > 0 ? labelIds.join(' ') : undefined"
    :data-scroll-container="element.display === 'radio' ? '' : undefined"
    @change="editor.setValue(element.id, $event)"
  />
</template>

<style lang="scss" scoped>
.choice-element {
  display: flex;
  width: 100%;
  height: 100%;
}

.choice-element--dropdown {
  --listbox-select-padding: 0 1mm;
  --listbox-select-align: var(--text-align, start);
}

.choice-element--segment {
  display: grid;
}
</style>
