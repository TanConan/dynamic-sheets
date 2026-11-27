<script lang="ts" setup>
import { computed } from "vue";

import { controlId } from "@/components/sheet/sheet-ids";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"checkbox">;
}>();

const script = useScriptStore();
const sheetStore = useSheetStore();
const { fallbackName } = useElementLabels(() => props.element);

const checked = computed(() => script.valueOf(props.element.id) === true);
</script>

<template>
  <div class="checkbox-element">
    <input
      :id="controlId(element.id)"
      type="checkbox"
      class="checkbox-element__input"
      :class="`checkbox-element__input--${element.appearance}`"
      :checked="checked"
      :aria-label="fallbackName"
      @change="sheetStore.setValue(element.id, ($event.target as HTMLInputElement).checked)"
    />
  </div>
</template>

<style lang="scss" scoped>
.checkbox-element {
  @include flex(row, center, center);
  height: 100%;
  container-type: size;
}

.checkbox-element__input {
  width: 80cqmin;
  height: 80cqmin;
  margin: 0;
  appearance: none;
  border: 0.3mm solid var(--sheet-border);
  background: var(--sheet-paper);
  cursor: pointer;

  &--square {
    border-radius: 0.8mm;
  }

  &--circle {
    border-radius: 50%;
  }

  &:checked {
    border-color: var(--sheet-primary);
    background: var(--sheet-primary);
    box-shadow: inset 0 0 0 0.6mm var(--sheet-paper);
  }
}
</style>
