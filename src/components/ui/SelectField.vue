<script lang="ts" setup generic="Value extends string">
import { useTemplateRef } from "vue";

import FormField from "@/components/ui/FormField.vue";
import SelectButton from "@/components/ui/SelectButton.vue";
import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  hint?: string;
  error?: string;
  hideLabel?: boolean;
}>();

const model = defineModel<Value>({ required: true });

const select = useTemplateRef("select");

function openPicker() {
  if (select.value !== null && !select.value.disabled && !select.value.matches(":open") && navigator.userActivation.isActive) {
    select.value.showPicker();
  }
}
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel" @label-click="openPicker">
    <template #default="{ control }">
      <select v-bind="control" ref="select" v-model="model" class="select-field">
        <SelectButton />
        <option v-for="option in options" :key="option.value" :value="option.value" class="select-field__option">
          <component :is="option.icon" v-if="option.icon" class="select-field__icon" aria-hidden="true" />
          {{ option.label }}
        </option>
      </select>
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
.select-field {
  @include control;
  @include flex(row, flex-start, center);
  width: 100%;

  &,
  &::picker(select) {
    appearance: base-select;
  }

  &::picker(select) {
    margin-block: var(--space-2xs);
    padding: var(--space-2xs);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-lg);
  }

  &::picker-icon {
    color: var(--color-text-muted);
  }
}

.select-field__option {
  @include menu-item-button;
  cursor: pointer;

  &:checked {
    font-weight: var(--font-weight-semibold);
  }

  &::checkmark {
    order: 1;
    margin-inline-start: auto;
    color: var(--color-primary);
  }
}

.select-field__icon {
  @include icon-size(var(--icon-size-sm));
}
</style>
