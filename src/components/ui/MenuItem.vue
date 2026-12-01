<script lang="ts" setup>
import type { Component } from "vue";

import { closeMenus } from "@/composables/use-menu-keyboard";
import IconCheck from "~icons/lucide/check";

withDefaults(
  defineProps<{
    icon?: Component;
    shortcut?: string;
    disabled?: boolean;
    danger?: boolean;
    checked?: boolean;
  }>(),
  { icon: undefined, shortcut: undefined, checked: undefined },
);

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
    <button
      type="button"
      :role="checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
      :aria-checked="checked"
      class="menu-item"
      :class="{ 'menu-item--danger': danger }"
      :disabled="disabled"
      @click="select"
    >
      <component :is="icon" v-if="icon" class="menu-item__icon" aria-hidden="true" />
      <span class="menu-item__label"><slot /></span>
      <kbd v-if="shortcut" class="menu-item__shortcut">{{ shortcut }}</kbd>
      <IconCheck v-if="checked !== undefined" class="menu-item__check" :class="{ 'menu-item__check--off': !checked }" aria-hidden="true" />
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

// A checkable item shows its check mark at the end; the space stays reserved while it is off.
.menu-item__check {
  @include icon-size(var(--icon-size-sm));
  color: var(--color-primary);

  &--off {
    visibility: hidden;
  }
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
