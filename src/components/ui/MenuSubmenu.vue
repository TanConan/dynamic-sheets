<script lang="ts" setup>
import { useEventListener } from "@vueuse/core";
import { useId, useTemplateRef, type Component } from "vue";

import { useMenuKeyboard } from "@/composables/use-menu-keyboard";
import IconChevronRight from "~icons/lucide/chevron-right";

defineProps<{
  label: string;
  icon?: Component;
}>();

const id = useId();
const anchorName = `--submenu-${id}`;
const item = useTemplateRef("item");
const trigger = useTemplateRef("trigger");
const menu = useTemplateRef("menu");
let openedByHover = false;

useMenuKeyboard(menu, () => !openedByHover);

const isOpen = () => menu.value?.matches(":popover-open") === true;

function openWithKeyboard() {
  openedByHover = false;
  menu.value?.showPopover();
}

function openOnHover(event: PointerEvent) {
  if (event.pointerType !== "mouse" || isOpen()) {
    return;
  }
  openedByHover = true;
  menu.value?.showPopover();
}

function closeOnSiblingHover(event: PointerEvent) {
  const entered = event.target instanceof Element ? event.target.closest("li") : null;
  if (event.pointerType === "mouse" && isOpen() && entered !== null && entered !== item.value && entered.parentElement === item.value?.parentElement) {
    menu.value?.hidePopover();
  }
}

useEventListener(() => item.value?.parentElement, "pointerover", closeOnSiblingHover);

useEventListener(menu, "toggle", (event: ToggleEvent) => {
  if (event.target === menu.value && event.newState === "closed") {
    openedByHover = false;
  }
});

function closeWithKeyboard() {
  menu.value?.hidePopover();
  trigger.value?.focus();
}
</script>

<template>
  <li ref="item" role="none">
    <button
      ref="trigger"
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      class="menu-submenu__trigger"
      :popovertarget="id"
      popovertargetaction="show"
      :style="`anchor-name: ${anchorName}`"
      @pointerenter="openOnHover"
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

// Opens next to its trigger, preferring the right and downwards; near the screen edges it flips to the left and/or
// upwards, and on screens too narrow for either side it opens below the trigger.
.menu-submenu__menu {
  @include popover-surface;
  position-area: inline-end span-block-end;
  position-try-fallbacks:
    flip-block,
    flip-inline,
    flip-block flip-inline,
    block-end span-inline-start;
}
</style>
