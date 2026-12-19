<script lang="ts" setup generic="Value extends string">
import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  disabled?: boolean;
}>();

const model = defineModel<readonly Value[]>({ required: true });

defineSlots<{
  label?: (props: { option: ChoiceOption<Value> }) => unknown;
}>();

function isPressed(value: Value) {
  return model.value.includes(value);
}

function toggle(value: Value) {
  model.value = isPressed(value) ? model.value.filter((current) => current !== value) : [...model.value, value];
}
</script>

<template>
  <ul class="toggle-chips" role="group" :aria-label="label">
    <li v-for="option in options" :key="option.value">
      <button
        type="button"
        class="toggle-chips__chip"
        :aria-pressed="isPressed(option.value)"
        :disabled="disabled"
        :title="option.label"
        @click="toggle(option.value)"
      >
        <slot name="label" :option="option">{{ option.label }}</slot>
      </button>
    </li>
  </ul>
</template>

<style lang="scss" scoped>
// A set of independent toggles that wrap like words: the pressed ones are filled, the others outlined.
.toggle-chips {
  @include flex(row, flex-start, center, var(--space-2xs));
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  list-style: none;
}

.toggle-chips__chip {
  @include flex(row, flex-start, center, var(--space-2xs));
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    border-color var(--duration-fast) var(--easing-standard);

  &:hover {
    background: var(--color-surface-hover);
  }

  &[aria-pressed="true"] {
    border-color: var(--color-primary);
    background: var(--color-primary-subtle);
  }

  &:focus-visible {
    @include focus-ring(1px);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}
</style>
