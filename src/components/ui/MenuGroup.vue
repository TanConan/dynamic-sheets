<script lang="ts" setup>
import { useId } from "vue";

defineProps<{
  label: string;
}>();

const headingId = useId();
</script>

<template>
  <li role="none" class="menu-group">
    <span :id="headingId" class="menu-group__label">{{ label }}</span>
    <ul role="group" class="menu-group__items" :aria-labelledby="headingId">
      <slot />
    </ul>
  </li>
</template>

<style lang="scss" scoped>
.menu-group + .menu-group::before {
  content: "";
  display: block;
  height: 1px;
  margin: var(--space-2xs) calc(-1 * var(--space-2xs));
  background: var(--color-border);
}

.menu-group__label {
  display: block;
  padding: var(--space-2xs) var(--space-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
}

.menu-group__items {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
