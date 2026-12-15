<script lang="ts" setup>
import { computed } from "vue";

import { controlId } from "@/components/sheet/sheet-ids";
import SheetNumberInput from "@/components/ui/SheetNumberInput.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { ElementOfType } from "@/model/elements";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import { numberParts } from "@/script";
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
const format = computed(() => script.numberFormatOf(props.element.id));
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
      layout="fill"
      :value="value"
      :range="settings.value.range"
      :segments="settings.value.segments"
      :buttons="element.stepButtons"
      :display="element.display"
      :orientation="element.orientation"
      :label="fallbackName"
      :disabled="script.isDisabled(element.id)"
      :format="format"
      @preview="editor.previewValue(element.id, $event)"
      @change="editor.setValue(element.id, $event)"
      @cancel="editor.discardPreview"
    >
      <template #value="{ value: shown }">
        <RenderedValue :parts="numberParts(shown, format)" />
      </template>
    </SheetNumberInput>
    <span v-else class="number-element__control number-element__control--plain" :title="settings ? errorMessage(settings.error) : undefined">
      <output class="number-element__value"><RenderedValue :parts="numberParts(value, format)" /></output>
    </span>
  </div>
</template>

<style lang="scss" scoped>
.number-element {
  height: 100%;
}

// Without a valid range there is nothing to choose from; the value is still shown (the error badge reports the range).
.number-element__control--plain {
  @include sheet-control-frame;
  display: flex;
  width: 100%;
  height: 100%;
}

.number-element__value {
  @include flex(row, var(--text-align, center), center);
  flex: 1;
  min-width: 0;
}
</style>
