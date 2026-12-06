<script lang="ts" setup generic="Value extends string">
import FormField from "@/components/ui/FormField.vue";
import ListboxSelect, { type ListboxOption } from "@/components/ui/ListboxSelect.vue";
import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  disabled?: boolean;
}>();

const model = defineModel<Value>({ required: true });

defineSlots<{
  label?: (props: { option: ListboxOption<Value> }) => unknown;
}>();
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel">
    <template #default="{ control }">
      <ListboxSelect v-bind="control" v-model="model" :options="options" :aria-label="label" :disabled="disabled">
        <template v-if="$slots.label" #label="{ option }">
          <slot name="label" :option="option" />
        </template>
      </ListboxSelect>
    </template>
  </FormField>
</template>
