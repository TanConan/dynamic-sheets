<script lang="ts" setup>
import { computed } from "vue";

import InlineControl from "@/components/sheet/InlineControl.vue";
import { styleProperties } from "@/components/sheet/sheet-style";
import SheetTag from "@/components/sheet/SheetTag.vue";
import type { InlineControl as Control, StringPart, ValueStyle } from "@/script";

const props = defineProps<{
  styleValue?: ValueStyle | undefined;
  control?: Control | undefined;
  tag?: boolean | undefined;
  tooltip?: readonly StringPart[] | undefined;
}>();

defineSlots<{
  default?(): unknown;
}>();

const style = computed(() => (props.styleValue === undefined ? undefined : styleProperties(props.styleValue)));
</script>

<template>
  <span
    class="presented-value"
    :class="{
      'presented-value--sized': styleValue?.fontSize !== undefined,
      'presented-value--marked': control === undefined && !tag,
    }"
    :style="style"
  >
    <InlineControl v-if="control" :control="control" />
    <SheetTag v-else-if="tag" :tooltip="tooltip"><slot /></SheetTag>
    <slot v-else />
  </span>
</template>

<style lang="scss" scoped>
// A value with its own font size gets the line height of the sheet for that size (see SheetElement): its line grows to
// the next half grid line instead of overlapping the lines around it.
.presented-value--sized {
  line-height: round(up, 1.25em, calc(var(--cell-size) / 2));
}

.presented-value--marked {
  @include sheet-marker;
}
</style>
