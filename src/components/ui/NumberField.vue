<script lang="ts" setup>
import { useId } from "vue";

import FormField from "@/components/ui/FormField.vue";

defineProps<{
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  lazy?: boolean;
}>();

const model = defineModel<number>({ required: true });

const unitId = useId();

function describedBy(controlDescription: string | undefined, hasUnit: boolean) {
  return [hasUnit ? unitId : undefined, controlDescription].filter(Boolean).join(" ") || undefined;
}

function update(event: Event) {
  const value = (event.target as HTMLInputElement).valueAsNumber;
  if (!Number.isNaN(value)) {
    model.value = value;
  }
}
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel">
    <template #default="{ control }">
      <span class="number-field">
        <input
          v-bind="control"
          :aria-describedby="describedBy(control['aria-describedby'], Boolean(unit))"
          class="number-field__input"
          type="number"
          inputmode="decimal"
          :value="model"
          :min="min"
          :max="max"
          :step="step"
          @input="lazy || update($event)"
          @change="lazy && update($event)"
        />
        <span v-if="unit" :id="unitId" class="number-field__unit" aria-hidden="true">{{ unit }}</span>
      </span>
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
.number-field {
  @include flex(row, flex-start, center, var(--space-xs));
}

.number-field__input {
  @include control;
  flex: 1;
  min-width: 0;
}

.number-field__unit {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>
