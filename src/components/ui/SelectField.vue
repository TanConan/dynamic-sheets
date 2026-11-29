<script lang="ts" setup generic="Value extends string">
import FormField from "@/components/ui/FormField.vue";
import ListboxSelect from "@/components/ui/ListboxSelect.vue";
import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  hint?: string;
  error?: string;
  hideLabel?: boolean;
}>();

const model = defineModel<Value>({ required: true });
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel">
    <template #default="{ control }">
      <ListboxSelect v-bind="control" v-model="model" :options="options" :aria-label="label" />
    </template>
  </FormField>
</template>
