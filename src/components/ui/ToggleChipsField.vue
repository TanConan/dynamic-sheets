<script lang="ts" setup generic="Value extends string">
import { useId } from "vue";

import ToggleChips from "@/components/ui/ToggleChips.vue";
import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  hint?: string | undefined;
  disabled?: boolean;
}>();

const model = defineModel<readonly Value[]>({ required: true });

defineSlots<{
  label?: (props: { option: ChoiceOption<Value> }) => unknown;
}>();

const hintId = useId();
</script>

<template>
  <div class="toggle-chips-field">
    <span class="toggle-chips-field__label" aria-hidden="true">{{ label }}</span>
    <ToggleChips v-model="model" :label="label" :options="options" :disabled="disabled" :aria-describedby="hint ? hintId : undefined">
      <template v-if="$slots.label" #label="{ option }">
        <slot name="label" :option="option" />
      </template>
    </ToggleChips>
    <p v-if="hint" :id="hintId" class="toggle-chips-field__hint">{{ hint }}</p>
  </div>
</template>

<style lang="scss" scoped>
.toggle-chips-field {
  @include flex(column, flex-start, stretch, var(--space-2xs));
  min-width: 0;
}

.toggle-chips-field__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.toggle-chips-field__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
