<script lang="ts" setup>
defineProps<{
  label: string;
}>();
</script>

<template>
  <span class="resource-mark">{{ label }}</span>
</template>

<style lang="scss" scoped>
// A small outlined word next to a resource's key, like "Theme" or "Built-in".
.resource-mark {
  flex-shrink: 0;
  padding: 0 var(--space-2xs);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
