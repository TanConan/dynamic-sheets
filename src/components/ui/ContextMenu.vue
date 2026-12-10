<script lang="ts" setup>
import { useEventListener } from "@vueuse/core";
import { nextTick, ref, useId, useTemplateRef } from "vue";

import { useMenuKeyboard } from "@/composables/use-menu-keyboard";
import type { Position } from "@/model/layout";

const id = useId();
const anchorName = `--context-menu-${id}`;
const menu = useTemplateRef("menu");
const anchor = useTemplateRef("anchor");
const point = ref<Position>({ x: 0, y: 0 });
const isOpen = ref(false);
let returnFocusTo: HTMLElement | null = null;

useMenuKeyboard(menu);

async function openAt(position: Position) {
  close();
  returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  point.value = position;
  await nextTick();
  const placed = anchor.value?.getBoundingClientRect();
  if (placed !== undefined && (placed.left !== position.x || placed.top !== position.y)) {
    point.value = { x: 2 * position.x - placed.left, y: 2 * position.y - placed.top };
    await nextTick();
  }
  menu.value?.showPopover();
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
    close();
  }
});
useEventListener(window, ["blur", "resize"], close);

defineExpose({ openAt, close });
</script>

<template>
  <span ref="anchor" class="context-menu__anchor" :style="`left: ${point.x}px; top: ${point.y}px; anchor-name: ${anchorName}`" aria-hidden="true" />
  <menu :id="id" ref="menu" popover="manual" role="menu" class="context-menu" :style="`position-anchor: ${anchorName}`">
    <slot />
  </menu>
</template>

<style lang="scss" scoped>
// The anchor sits at the pressed point. Inside a dialog its `translate` makes the dialog the containing block of the
// fixed anchor, so `openAt` measures where the anchor landed and corrects its position.
.context-menu__anchor {
  position: fixed;
  width: 0;
  height: 0;
  pointer-events: none;
}

.context-menu {
  @include popover-surface;
  position-area: block-end span-inline-end;
  position-try-fallbacks:
    flip-block,
    flip-inline,
    flip-block flip-inline;
}
</style>
