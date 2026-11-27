<script lang="ts" setup>
import { useId, useTemplateRef, type Component } from "vue";

import { useMenuKeyboard } from "@/composables/use-menu-keyboard";
import IconChevronRight from "~icons/lucide/chevron-right";

defineProps<{
  label: string;
  icon?: Component;
}>();

const id = useId();
const anchorName = `--submenu-${id}`;
const trigger = useTemplateRef("trigger");
const menu = useTemplateRef("menu");

useMenuKeyboard(menu);

function openWithKeyboard() {
  menu.value?.showPopover();
}

function closeWithKeyboard() {
  menu.value?.hidePopover();
  trigger.value?.focus();
}
</script>

<template>
  <li role="none">
    <button
      ref="trigger"
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      class="menu-submenu__trigger"
      :popovertarget="id"
      :style="`anchor-name: ${anchorName}`"
      @keydown.right.prevent="openWithKeyboard"
    >
      <component :is="icon" v-if="icon" class="menu-submenu__icon" aria-hidden="true" />
      <span class="menu-submenu__label">{{ label }}</span>
      <IconChevronRight class="menu-submenu__icon" aria-hidden="true" />
    </button>

    <menu
      :id="id"
      ref="menu"
      popover
      role="menu"
      class="menu-submenu__menu"
      :style="`position-anchor: ${anchorName}`"
      @keydown.left.stop.prevent="closeWithKeyboard"
    >
      <slot />
    </menu>
  </li>
</template>

<style lang="scss" scoped>
.menu-submenu__trigger {
  @include menu-item-button;

  &:has(+ :popover-open) {
    background: var(--color-surface-hover);
  }
}

.menu-submenu__label {
  @include truncate;
  flex: 1;
}

.menu-submenu__icon {
  @include icon-size(var(--icon-size-sm));
}

.menu-submenu__menu {
  @include popover-surface;
  position-area: inline-end span-block-end;
  position-try-fallbacks:
    flip-inline,
    block-end span-inline-start;
}
</style>
