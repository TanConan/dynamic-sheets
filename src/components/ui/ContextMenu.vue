<script lang="ts" setup>
import { useEventListener } from "@vueuse/core";
import { nextTick, readonly, ref, useId, useTemplateRef } from "vue";

import { useMenuKeyboard } from "@/composables/use-menu-keyboard";
import type { Position } from "@/model/layout";

const VIEWPORT_MARGIN = 8;

const id = useId();
const menu = useTemplateRef("menu");
const isOpen = ref(false);
let returnFocusTo: HTMLElement | null = null;

useMenuKeyboard(menu);

function besidePoint(at: number, size: number, available: number) {
  const fitsAfter = at + size <= available - VIEWPORT_MARGIN;
  const fitsBefore = at - size >= VIEWPORT_MARGIN;
  const start = fitsAfter || !fitsBefore ? at : at - size;
  return Math.max(VIEWPORT_MARGIN, Math.min(start, available - size - VIEWPORT_MARGIN));
}

async function openAt(position: Position) {
  close();
  await nextTick();
  const element = menu.value;
  if (element === null) {
    return;
  }
  returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  element.style.left = `${position.x}px`;
  element.style.top = `${position.y}px`;
  element.showPopover();
  element.style.left = `${besidePoint(position.x, element.offsetWidth, document.documentElement.clientWidth)}px`;
  element.style.top = `${besidePoint(position.y, element.offsetHeight, document.documentElement.clientHeight)}px`;
}

function close() {
  if (!menu.value?.matches(":popover-open")) {
    return;
  }
  for (const submenu of menu.value.querySelectorAll<HTMLElement>(":popover-open")) {
    submenu.hidePopover();
  }
  menu.value.hidePopover();
}

function closeOnOutsidePointer(event: PointerEvent) {
  if (isOpen.value && event.target instanceof Node && !menu.value?.contains(event.target)) {
    close();
  }
}

function restoreFocus() {
  const focused = document.activeElement;
  if (focused === document.body || (focused !== null && menu.value?.contains(focused))) {
    returnFocusTo?.focus({ preventScroll: true });
  }
  returnFocusTo = null;
}

useEventListener(menu, "toggle", (event: ToggleEvent) => {
  if (event.target !== menu.value) {
    return;
  }
  isOpen.value = event.newState === "open";
  if (!isOpen.value) {
    restoreFocus();
  }
});
useEventListener(document, "pointerdown", closeOnOutsidePointer, { capture: true });
useEventListener(document, "keydown", (event: KeyboardEvent) => {
  if (isOpen.value && event.key === "Escape") {
    event.preventDefault();
    close();
  }
});
useEventListener(window, ["blur", "resize"], close);

defineExpose({ openAt, close, isOpen: readonly(isOpen) });
</script>

<template>
  <menu :id="id" ref="menu" popover="manual" role="menu" class="context-menu">
    <slot />
  </menu>
</template>

<style lang="scss" scoped>
// Opens at the pressed point, below and to the right of it; where there is no room it flips to the other side
// (`openAt` measures it). It is positioned with plain viewport coordinates instead of an anchor: a menu in the top
// layer is never moved by a transformed ancestor (a dialog), while Safari rejects an anchor inside one.
.context-menu {
  @include popover-surface;
  position: fixed;
}
</style>
