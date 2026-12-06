<script lang="ts" setup>
import type { Component } from "vue";
import { useI18n } from "vue-i18n";

import IconButton from "@/components/ui/IconButton.vue";
import type { Tone } from "@/components/ui/types";
import IconX from "~icons/lucide/x";

withDefaults(
  defineProps<{
    message: string;
    icon?: Component;
    tone?: Tone;
    actionLabel?: string;
  }>(),
  { icon: undefined, tone: "neutral", actionLabel: undefined },
);

const emit = defineEmits<{
  dismiss: [];
  action: [];
}>();

const { t } = useI18n();
</script>

<template>
  <output class="app-toast" :class="`app-toast--${tone}`" :role="tone === 'danger' ? 'alert' : 'status'">
    <component :is="icon" v-if="icon" class="app-toast__icon" aria-hidden="true" />
    <span class="app-toast__message">{{ message }}</span>
    <button v-if="actionLabel" type="button" class="app-toast__action" @click="emit('action')">{{ actionLabel }}</button>
    <IconButton class="app-toast__dismiss" :icon="IconX" :label="t('common.close')" size="sm" @click="emit('dismiss')" />
  </output>
</template>

<style lang="scss" scoped>
// A short message floating above the page. The tone sets its background; neutral toasts look like the other floating UI.
.app-toast {
  @include flex(row, flex-start, center, var(--space-xs));
  max-width: 100%;
  padding: var(--space-2xs) var(--space-2xs) var(--space-2xs) var(--space-sm);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  font-size: var(--font-size-sm);
  transition:
    opacity var(--duration-base) var(--easing-standard),
    scale var(--duration-base) var(--easing-standard);

  @starting-style {
    opacity: 0;
    scale: 0.95;
  }

  &--neutral {
    border-color: var(--color-border);
    background: var(--color-surface);
    color: var(--color-text);
  }

  &--primary {
    background: var(--color-primary);
    color: var(--color-on-primary);
  }

  &--success {
    background: var(--color-success);
    color: var(--color-on-success);
  }

  &--warning {
    background: var(--color-warning);
    color: var(--color-on-warning);
  }

  &--danger {
    background: var(--color-danger);
    color: var(--color-on-danger);
  }
}

.app-toast__icon {
  @include icon-size(var(--icon-size-md));
}

.app-toast__message {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

// The optional action is a text button in the color of the toast, like the dismiss button.
.app-toast__action {
  flex-shrink: 0;
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border-radius: var(--radius-sm);
  font-weight: var(--font-weight-semibold);
  white-space: nowrap;
  transition: background-color var(--duration-fast) var(--easing-standard);

  &:hover {
    background: color-mix(in oklch, currentColor 15%, transparent);
  }

  &:focus-visible {
    @include focus-ring(-2px);
  }
}

.app-toast__dismiss {
  color: inherit;

  &:hover:not(:disabled) {
    background: color-mix(in oklch, currentColor 15%, transparent);
    color: inherit;
  }
}
</style>
