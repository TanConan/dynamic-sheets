<script lang="ts" setup>
import { computed } from "vue";

import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { referenceValue, type ReferenceValue } from "@/script";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  label: string;
  hint?: string;
  disabled?: boolean;
  unsetLabel?: string;
}>();

const model = defineModel<ReferenceValue | undefined>({ required: true });

const UNSET = "";

const sheetStore = useSheetStore();
const { renderedColorOf } = useRenderedColor();

const key = computed({
  get: () => model.value?.key ?? UNSET,
  set: (next: string) => (model.value = next === UNSET ? undefined : referenceValue("color", next)),
});

const options = computed((): ChoiceOption<string>[] => {
  const keys = sheetStore.colors.map((color) => color.key);
  const missing = keys.includes(key.value) || key.value === UNSET ? [] : [key.value];
  const unset = props.unsetLabel === undefined ? [] : [{ value: UNSET, label: props.unsetLabel }];
  return [...unset, ...[...keys, ...missing].map((value) => ({ value, label: value }))];
});
</script>

<template>
  <SelectField v-model="key" :label="label" :hint="hint" :options="options" :disabled="disabled">
    <template #label="{ option }">
      <span v-if="option.value === UNSET">{{ option.label }}</span>
      <span v-else class="color-select-field__color">
        <ColorSwatch v-if="renderedColorOf(option.value)" :color="renderedColorOf(option.value) ?? ''" />
        <code>{{ option.label }}</code>
      </span>
    </template>
  </SelectField>
</template>

<style lang="scss" scoped>
.color-select-field__color {
  @include flex(row, flex-start, center, var(--space-xs));
}
</style>
