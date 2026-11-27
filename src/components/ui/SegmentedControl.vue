<script lang="ts" setup generic="Value extends string">
import { useId } from "vue";

import type { ChoiceOption } from "@/components/ui/types";

defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  iconOnly?: boolean;
}>();

const model = defineModel<Value>({ required: true });

const name = useId();
</script>

<template>
  <fieldset class="segmented-control">
    <legend class="segmented-control__legend">{{ label }}</legend>
    <label v-for="option in options" :key="option.value" class="segmented-control__option" :title="iconOnly ? option.label : undefined">
      <input v-model="model" class="segmented-control__input" type="radio" :name="name" :value="option.value" />
      <component :is="option.icon" v-if="option.icon" class="segmented-control__icon" aria-hidden="true" />
      <span :class="{ 'segmented-control__text--hidden': iconOnly && option.icon }">{{ option.label }}</span>
    </label>
  </fieldset>
</template>

<style lang="scss" scoped>
.segmented-control {
  @include flex(row, flex-start, stretch, 2px);
  width: fit-content;
  min-inline-size: 0;
  padding: 3px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-background);
}

.segmented-control__legend {
  @include visually-hidden;
}

.segmented-control__option {
  @include flex(row, center, center, var(--space-xs));
  min-height: calc(var(--control-height) - 8px);
  padding: 0 var(--space-sm);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  user-select: none;
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    color var(--duration-fast) var(--easing-standard);

  &:hover {
    color: var(--color-text);
  }

  &:has(:checked) {
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-sm);
  }

  &:has(:focus-visible) {
    outline: 2px solid var(--color-focus-ring);
    outline-offset: 1px;
  }
}

.segmented-control__input {
  @include visually-hidden;
}

.segmented-control__icon {
  @include icon-size(var(--icon-size-sm));
}

.segmented-control__text--hidden {
  @include visually-hidden;
}
</style>
