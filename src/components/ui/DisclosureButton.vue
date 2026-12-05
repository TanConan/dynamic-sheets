<script lang="ts" setup>
import IconChevronRight from "~icons/lucide/chevron-right";

defineProps<{
  label: string;
  text?: string;
  controls?: string;
  disabled?: boolean;
}>();

const expanded = defineModel<boolean>("expanded", { required: true });
</script>

<template>
  <button
    type="button"
    class="disclosure-button"
    :class="{ 'disclosure-button--text': text !== undefined }"
    :aria-expanded="expanded"
    :aria-controls="controls"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    @click="expanded = !expanded"
  >
    <span v-if="text !== undefined" class="disclosure-button__text" aria-hidden="true">{{ text }}</span>
    <IconChevronRight class="disclosure-button__icon" aria-hidden="true" />
  </button>
</template>

<style lang="scss" scoped>
// Inline, so it lines up with the text around it (e.g. right-aligned in a table cell).
.disclosure-button {
  @include flex(row, center, center, var(--space-2xs));
  display: inline-flex;
  flex-shrink: 0;
  min-width: var(--control-height-sm);
  height: var(--control-height-sm);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    color var(--duration-fast) var(--easing-standard);

  &--text {
    padding-inline: var(--space-xs) var(--space-2xs);
  }

  &:hover:not(:disabled) {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }

  &:focus-visible {
    @include focus-ring(0);
  }
}

// A disabled toggle (nothing to unfold) keeps the room of its chevron, so its text lines up with the others.
.disclosure-button__icon {
  @include icon-size(var(--icon-size-sm));
  transition: rotate var(--duration-fast) var(--easing-standard);

  :disabled > & {
    visibility: hidden;
  }

  [aria-expanded="true"] > & {
    rotate: 90deg;
  }
}
</style>
