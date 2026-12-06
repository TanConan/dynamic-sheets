<script lang="ts" setup>
import type { Component } from "vue";

import type { ButtonVariant } from "@/components/ui/types";

withDefaults(
  defineProps<{
    variant?: ButtonVariant;
    size?: "sm" | "md";
    icon?: Component;
    type?: "button" | "submit" | "reset";
  }>(),
  { variant: "secondary", size: "md", icon: undefined, type: "button" },
);
</script>

<template>
  <button :type="type" class="app-button" :class="[`app-button--${variant}`, `app-button--${size}`]">
    <component :is="icon" v-if="icon" class="app-button__icon" aria-hidden="true" />
    <slot />
  </button>
</template>

<style lang="scss" scoped>
.app-button {
  @include flex(row, center, center, var(--space-xs));
  min-height: var(--control-height);
  padding: 0 var(--space-md);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    border-color var(--duration-fast) var(--easing-standard);

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &--primary {
    background: var(--color-primary);
    color: var(--color-on-primary);

    &:hover:not(:disabled) {
      background: var(--color-primary-hover);
    }
  }

  &--secondary {
    background: var(--color-surface);
    border-color: var(--color-border-strong);

    &:hover:not(:disabled) {
      background: var(--color-surface-hover);
    }
  }

  &--sm {
    min-height: var(--control-height-sm);
    padding: 0 var(--space-xs);
  }

  &--ghost:hover:not(:disabled) {
    background: var(--color-surface-hover);
  }

  // A ghost button in the color of its surroundings, for colored backgrounds like toasts.
  &--inherit {
    color: inherit;

    &:hover:not(:disabled) {
      background: color-mix(in oklch, currentColor 15%, transparent);
    }
  }

  &--danger {
    background: var(--color-danger);
    color: var(--color-on-danger);

    &:hover:not(:disabled) {
      background: var(--color-danger-hover);
    }
  }
}

.app-button__icon {
  @include icon-size;
}
</style>
