<script lang="ts" setup>
import type { Component } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import type { Tone } from "@/components/ui/types";
import IconX from "~icons/lucide/x";

withDefaults(
  defineProps<{
    message?: string;
    icon?: Component;
    tone?: Tone;
    actionLabel?: string;
  }>(),
  { message: undefined, icon: undefined, tone: "neutral", actionLabel: undefined },
);

const emit = defineEmits<{
  dismiss: [];
  action: [];
}>();

defineSlots<{
  default?(): unknown;
}>();

const { t } = useI18n();
</script>

<template>
  <output class="app-toast" :class="`app-toast--${tone}`" :role="tone === 'danger' ? 'alert' : 'status'">
    <component :is="icon" v-if="icon" class="app-toast__icon" aria-hidden="true" />
    <span class="app-toast__message">
      <slot>{{ message }}</slot>
    </span>
    <AppButton v-if="actionLabel" variant="inherit" size="sm" @click="emit('action')">{{ actionLabel }}</AppButton>
    <IconButton variant="inherit" :icon="IconX" :label="t('common.close')" size="sm" @click="emit('dismiss')" />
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
</style>
