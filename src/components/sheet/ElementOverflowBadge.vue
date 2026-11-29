<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import IconChevronsDown from "~icons/lucide/chevrons-down";

const { t } = useI18n();
</script>

<template>
  <span class="element-overflow-badge" role="img" :aria-label="t('design.overflow')" :title="t('design.overflow')">
    <IconChevronsDown class="element-overflow-badge__icon" aria-hidden="true" />
  </span>
</template>

<style lang="scss" scoped>
.element-overflow-badge {
  @include flex(row, center, center);
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 1;
  width: 1.125rem;
  height: 1.125rem;
  border: 2px solid var(--sheet-paper);
  border-radius: var(--radius-full);
  background: var(--color-warning);
  color: var(--color-neutral-0);
  transform-origin: 100% 100%;
  transform: scale(calc(1 / var(--sheet-zoom, 1))) translate(var(--badge-offset-x, 50%), var(--badge-offset-y, 50%));
}

.element-overflow-badge__icon {
  @include icon-size(0.75rem);
}
</style>
