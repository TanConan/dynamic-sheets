<script lang="ts" setup>
import { colorVariable } from "@/components/sheet/sheet-style";

defineProps<{
  colorKey: string;
  fillKey?: string;
}>();
</script>

<template>
  <span class="sheet-color-swatch" role="img" :aria-label="colorKey" :style="{ background: colorVariable(fillKey ?? colorKey) }" />
</template>

<style lang="scss" scoped>
// A color value in running text: a square in the color (or in the style color of the value, `fillKey`), as large as an
// inline checkbox and aligned like it, centered on the height of capital letters.
.sheet-color-swatch {
  --sheet-color-swatch-size: 1em;

  display: inline-block;
  width: var(--sheet-color-swatch-size);
  height: var(--sheet-color-swatch-size);
  margin: 0 0.1em;
  vertical-align: calc((1cap - var(--sheet-color-swatch-size)) / 2);
  @include sheet-control-frame;
}
</style>
