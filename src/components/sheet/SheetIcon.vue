<script lang="ts" setup>
import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import { useIconStore } from "@/stores/icon-store";

defineProps<{
  iconKey: string;
}>();

const icons = useIconStore();
</script>

<template>
  <MaskedIcon class="sheet-icon" :image="icons.imageOf(iconKey)" :label="iconKey" />
</template>

<style lang="scss" scoped>
// An icon value in running text, in the text color (or the style color of its value): as large as an inline checkbox
// and a color swatch and aligned like them, centered on the height of capital letters.
.sheet-icon {
  --sheet-icon-size: 1em;

  width: var(--sheet-icon-size);
  margin: 0 0.1em;
  vertical-align: calc((1cap - var(--sheet-icon-size)) / 2);
}
</style>
