<script lang="ts" setup>
import { computed } from "vue";

import { renderedPartsToText } from "@/components/sheet/rendered-parts";
import { controlId } from "@/components/sheet/sheet-ids";
import SelectButton from "@/components/ui/SelectButton.vue";
import { useCenteredPicker } from "@/composables/use-centered-picker";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"select">;
}>();

const script = useScriptStore();
const sheetStore = useSheetStore();
const { fallbackName } = useElementLabels(() => props.element);
const { centerSelectedOptionOnOpen, resetWhenFocusLeaves } = useCenteredPicker();

const labels = computed(() => script.optionLabelsOf(props.element.id).map(renderedPartsToText));
const value = computed(() => String(script.valueOf(props.element.id) ?? ""));
</script>

<template>
  <select
    :id="controlId(element.id)"
    class="select-element"
    :value="value"
    :disabled="element.options.length === 0"
    :aria-label="fallbackName"
    @change="sheetStore.setValue(element.id, ($event.target as HTMLSelectElement).value)"
    @focusin="centerSelectedOptionOnOpen"
    @focusout="resetWhenFocusLeaves"
  >
    <SelectButton />
    <option v-for="(option, index) in element.options" :key="option.id" :value="option.key">{{ labels[index] }}</option>
  </select>
</template>

<style lang="scss" scoped>
.select-element {
  @include flex(row, flex-start, center);
  width: 100%;
  height: 100%;
  padding: 0 1mm;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;

  &,
  &::picker(select) {
    appearance: base-select;
  }

  &::picker-icon {
    color: var(--sheet-primary);
  }

  :deep(.select-button) {
    justify-content: var(--text-align, start);
  }

  &::picker(select) {
    padding: var(--space-2xs);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-lg);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-regular);
    zoom: calc(1 / var(--sheet-zoom, 1));
  }

  option {
    padding: var(--space-xs) var(--space-sm);
    border-radius: var(--radius-sm);

    &:checked {
      background: var(--color-primary-subtle);
      color: var(--color-primary);
    }
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}
</style>
