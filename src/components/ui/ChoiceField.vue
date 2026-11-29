<script lang="ts" setup generic="Value extends string">
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  iconOnly?: boolean;
}>();

const model = defineModel<Value>({ required: true });
</script>

<template>
  <div class="choice-field">
    <span class="choice-field__label" aria-hidden="true">{{ label }}</span>
    <SegmentedControl v-model="model" :label="label" :options="options" :icon-only="iconOnly" />
  </div>
</template>

<style lang="scss" scoped>
.choice-field {
  @include flex(column, flex-start, flex-start, var(--space-2xs));
  min-width: 0;
}

.choice-field__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}
</style>
