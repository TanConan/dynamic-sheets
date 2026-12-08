<script lang="ts" setup>
import type { Component } from "vue";

import type { ButtonVariant, Tone } from "@/components/ui/types";

withDefaults(
  defineProps<{
    icon: Component;
    label: string;
    variant?: ButtonVariant;
    size?: "sm" | "md";
    pressed?: boolean;
    type?: "button" | "submit" | "reset";
    tone?: Tone;
    shortcut?: string;
  }>(),
  { variant: "ghost", size: "md", pressed: undefined, type: "button", tone: "neutral", shortcut: undefined },
);
</script>

<template>
  <button
    :type="type"
    class="icon-button"
    :class="[`icon-button--${variant}`, `icon-button--${size}`, `icon-button--tone-${tone}`]"
    :aria-label="label"
    :title="shortcut === undefined ? label : `${label} (${shortcut})`"
    :aria-pressed="pressed"
  >
    <component :is="icon" class="icon-button__icon" aria-hidden="true" />
  </button>
</template>

<style lang="scss" scoped>
.icon-button {
  @include flex(row, center, center);
  flex-shrink: 0;
  aspect-ratio: 1;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    color var(--duration-fast) var(--easing-standard);

  &--md {
    width: var(--control-height);
  }

  &--sm {
    width: var(--control-height-sm);
  }

  &:hover:not(:disabled) {
    color: var(--color-text);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &--ghost:hover:not(:disabled) {
    background: var(--color-surface-hover);
  }

  &--secondary {
    background: var(--color-surface);
    border-color: var(--color-border-strong);

    &:hover:not(:disabled) {
      background: var(--color-surface-hover);
    }
  }

  &--primary {
    background: var(--color-primary);
    color: var(--color-on-primary);

    &:hover:not(:disabled) {
      background: var(--color-primary-hover);
      color: var(--color-on-primary);
    }
  }

  &--danger {
    color: var(--color-danger);

    &:hover:not(:disabled) {
      background: var(--color-danger-subtle);
      color: var(--color-danger);
    }
  }

  // A ghost button in the color of its surroundings, for colored backgrounds like toasts.
  &--inherit {
    color: inherit;

    &:hover:not(:disabled) {
      background: color-mix(in oklch, currentColor 15%, transparent);
      color: inherit;
    }
  }

  &[aria-pressed="true"] {
    background: var(--color-primary-subtle);
    color: var(--color-primary);
  }
}

.icon-button__icon {
  @include icon-size;
}

// A tone colors the icon, e.g. to confirm an action (success) or report that it failed (danger).
@each $tone in primary, success, warning, danger {
  .icon-button--tone-#{$tone} .icon-button__icon {
    color: var(--color-#{$tone});
  }
}
</style>
