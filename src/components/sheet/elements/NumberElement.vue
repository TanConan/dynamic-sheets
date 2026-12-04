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

const settings = computed(() => script.numberSettingsOf(props.element.id));
const vertical = computed(() => props.element.display === "progress" && props.element.orientation === "vertical");
const value = computed(() => {
  const current = script.valueOf(props.element.id);
  return typeof current === "number" ? current : 0;
});
</script>

<template>
  <div class="number-element">
    <SheetNumberInput
      v-if="settings?.ok"
      :id="controlId(element.id)"
      class="number-element__control"
      :class="{ 'number-element__control--vertical': vertical }"
      :value="value"
      :range="settings.value.range"
      :segments="settings.value.segments"
      :buttons="element.stepButtons"
      :display="element.display"
      :orientation="element.orientation"
      :label="fallbackName"
      @preview="editor.previewValue(element.id, $event)"
      @change="editor.setValue(element.id, $event)"
      @cancel="editor.discardPreview"
    />
    <span v-else class="number-element__control number-element__control--plain" :title="settings ? errorMessage(settings.error) : undefined">
      <output class="number-element__value">{{ formatValue(value) }}</output>
    </span>
  </div>
</template>

<style lang="scss" scoped>
.number-element {
  height: 100%;
  container-type: size;
}

// The buttons are at most square and never take more than 30 % of the length each.
.number-element__control {
  --sheet-number-input-step-size: min(100cqh, 30cqw);

  display: flex;
  width: 100%;
  height: 100%;
}

.number-element__control--vertical {
  --sheet-number-input-step-size: min(100cqw, 30cqh);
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

// Too short for buttons: only the value remains.
@container (width < 4em) {
  .number-element__control:not(.number-element__control--vertical) :deep(.sheet-number-input__step) {
    display: none;
  }
}

@container (height < 4em) {
  .number-element__control--vertical :deep(.sheet-number-input__step) {
    display: none;
  }
}
</style>
