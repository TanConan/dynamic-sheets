<script lang="ts" setup>
defineProps<{
  image: string | undefined;
  label?: string;
}>();
</script>

<template>
  <span
    class="masked-icon"
    :style="{ '--masked-icon-image': image ?? 'none' }"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  />
</template>

<style lang="scss" scoped>
// An icon drawn as a silhouette: its image (a CSS `url()`) is a mask filled with the text color, so every icon takes
// the color around it and the content of the file never runs. The size is set by whoever places it, 1.25em by default.
.masked-icon {
  display: inline-block;
  flex-shrink: 0;
  width: 1.25em;
  aspect-ratio: 1;
  background: currentColor;
  mask: var(--masked-icon-image) center / contain no-repeat;
}
</style>
