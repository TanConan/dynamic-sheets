<script lang="ts" setup>
import { computed } from "vue";

import { controlId } from "@/components/sheet/sheet-ids";
import SheetNumberInput from "@/components/ui/SheetNumberInput.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { ElementOfType } from "@/model/elements";
import { formatValue } from "@/script";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: ElementOfType<"number">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
const errorMessage = useScriptErrorMessage();
const { fallbackName } = useElementLabels(() => props.element);

const range = computed(() => script.rangeOf(props.element.id));
const value = computed(() => {
  const current = script.valueOf(props.element.id);
  return typeof current === "number" ? current : 0;
});
</script>

<template>
  <div class="number-element">
    <SheetNumberInput
      v-if="range?.ok"
      :id="controlId(element.id)"
      class="number-element__control"
      :value="value"
      :range="range.value"
      :buttons="element.stepButtons"
      :label="fallbackName"
      @change="editor.setValue(element.id, $event)"
    />
    <span v-else class="number-element__control number-element__control--plain" :title="range ? errorMessage(range.error) : undefined">
      <output class="number-element__value">{{ formatValue(value) }}</output>
    </span>
  </div>
</template>

<style lang="scss" scoped>
.number-element {
  height: 100%;
  container-type: size;
}

// The buttons are at most square and never take more than 30 % of the width each.
.number-element__control {
  --sheet-number-input-step-width: min(100cqh, 30cqw);

  display: flex;
  width: 100%;
  height: 100%;
}

// Without a valid range there is nothing to choose from; the value is still shown (the error badge reports the range).
.number-element__control--plain {
  @include sheet-control-frame;
}

.number-element__value {
  @include flex(row, var(--text-align, center), center);
  flex: 1;
  min-width: 0;
}

// Too narrow for buttons: only the value remains.
@container (width < 4em) {
  .number-element__control :deep(.sheet-number-input__step) {
    display: none;
  }
}
</style>
