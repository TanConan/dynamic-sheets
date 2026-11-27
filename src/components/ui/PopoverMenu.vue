<script lang="ts" setup>
import { useId, useTemplateRef } from "vue";

import { useMenuKeyboard } from "@/composables/use-menu-keyboard";

withDefaults(
  defineProps<{
    align?: "start" | "end";
  }>(),
  { align: "start" },
);

const id = useId();
const anchorName = `--popover-menu-${id}`;
const menu = useTemplateRef("menu");

useMenuKeyboard(menu);

const trigger = {
  popovertarget: id,
  "aria-haspopup": "menu",
  style: `anchor-name: ${anchorName}`,
} as const;
</script>

<template>
  <slot name="trigger" :trigger="trigger" />
  <menu :id="id" ref="menu" popover role="menu" class="popover-menu" :class="`popover-menu--${align}`" :style="`position-anchor: ${anchorName}`">
    <slot />
  </menu>
</template>

<style lang="scss" scoped>
.popover-menu {
  @include popover-surface;
  margin-block: var(--space-2xs);
  position-try-fallbacks:
    flip-block,
    flip-inline,
    flip-block flip-inline;

  &--start {
    position-area: block-end span-inline-end;
  }

  &--end {
    position-area: block-end span-inline-start;
  }
}
</style>
