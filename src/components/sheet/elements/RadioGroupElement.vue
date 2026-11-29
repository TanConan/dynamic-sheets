<script lang="ts" setup>
import { computed } from "vue";

import { renderedPartsToText } from "@/components/sheet/rendered-parts";
import { controlId } from "@/components/sheet/sheet-ids";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"radio-group">;
}>();

const script = useScriptStore();
const sheetStore = useSheetStore();
const { labelIds, fallbackName } = useElementLabels(() => props.element);

const labels = computed(() => script.optionLabelsOf(props.element.id).map(renderedPartsToText));
const value = computed(() => script.valueOf(props.element.id));
</script>

<template>
  <fieldset
    class="radio-group-element"
    data-scroll-container
    :class="`radio-group-element--${element.orientation}`"
    :aria-labelledby="labelIds.length > 0 ? labelIds.join(' ') : undefined"
    :aria-label="fallbackName"
  >
    <label v-for="(option, index) in element.options" :key="option.id" class="radio-group-element__option">
      <input
        type="radio"
        class="radio-group-element__input"
        :name="controlId(element.id)"
        :value="option.key"
        :checked="value === option.key"
        @change="sheetStore.setValue(element.id, option.key)"
      />
      <span>{{ labels[index] }}</span>
    </label>
  </fieldset>
</template>

<style lang="scss" scoped>
.radio-group-element {
  display: flex;
  gap: 1mm 3mm;
  height: 100%;
  min-inline-size: 0;
  border: none;

  &--vertical {
    flex-direction: column;
    align-items: var(--text-align, start);
  }

  &--horizontal {
    flex-flow: row wrap;
    justify-content: var(--text-align, start);
    align-items: center;
  }
}

.radio-group-element__option {
  @include flex(row, flex-start, center, 1mm);
  cursor: pointer;
}

.radio-group-element__input {
  flex-shrink: 0;
  width: 1em;
  height: 1em;
  margin: 0;
  appearance: none;
  border: 0.3mm solid var(--sheet-border);
  border-radius: 50%;
  background: var(--sheet-paper);
  cursor: pointer;

  &:checked {
    border-color: var(--sheet-primary);
    background: var(--sheet-primary);
    box-shadow: inset 0 0 0 0.25em var(--sheet-paper);
  }
}
</style>
