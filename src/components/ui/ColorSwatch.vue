<script lang="ts" setup>
defineProps<{
  color: string;
  label?: string;
}>();
</script>

<template>
  <span
    class="color-swatch"
    :style="{ '--color-swatch-value': color }"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :title="label"
    :aria-hidden="label ? undefined : 'true'"
  />
</template>

<style lang="scss" scoped>
// A small square filled with any CSS color (also relative colors such as the automatic dark value). The size is set by
// whoever places it, 1.25em by default.
.color-swatch {
  display: inline-block;
  flex-shrink: 0;
  width: 1.25em;
  aspect-ratio: 1;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-swatch-value);
}
</style>
