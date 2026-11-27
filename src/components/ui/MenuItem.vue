<script lang="ts" setup>
import type { Component } from "vue";

import { closeMenus } from "@/composables/use-menu-keyboard";

defineProps<{
  icon?: Component;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
}>();

const emit = defineEmits<{
  select: [];
}>();

function select(event: MouseEvent) {
  emit("select");
  if (event.currentTarget instanceof Element) {
    closeMenus(event.currentTarget);
  }
}
</script>

<template>
  <li role="none">
    <button type="button" role="menuitem" class="menu-item" :class="{ 'menu-item--danger': danger }" :disabled="disabled" @click="select">
      <component :is="icon" v-if="icon" class="menu-item__icon" aria-hidden="true" />
      <span class="menu-item__label"><slot /></span>
      <kbd v-if="shortcut" class="menu-item__shortcut">{{ shortcut }}</kbd>
    </button>
  </li>
</template>

<style lang="scss" scoped>
.menu-item {
  @include menu-item-button;

  &--danger {
    color: var(--color-danger);

    &:hover:not(:disabled),
    &:focus-visible {
      background: var(--color-danger-subtle);
    }
  }
}

.menu-item__icon {
  @include icon-size(var(--icon-size-sm));
}

.menu-item__label {
  @include truncate;
  flex: 1;
}

.menu-item__shortcut {
  display: none;
  color: var(--color-text-muted);
  font-family: inherit;
  font-size: var(--font-size-xs);

  @media (pointer: fine) {
    display: inline;
  }
}
</style>
