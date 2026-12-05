<script lang="ts" setup>
import type { Component } from "vue";
import { useI18n } from "vue-i18n";

defineProps<{
  icon: Component;
}>();

const { t } = useI18n();
</script>

<template>
  <div class="placeholder-tab">
    <component :is="icon" class="placeholder-tab__icon" aria-hidden="true" />
    <p class="placeholder-tab__text">{{ t("resourcesDialog.notImplemented") }}</p>
  </div>
</template>

<style lang="scss" scoped>
// A tab whose resources come with a later phase: its icon and a short note, centered.
.placeholder-tab {
  @include flex(column, center, center, var(--space-sm));
  padding-block: var(--space-xl);
  color: var(--color-text-muted);
  text-align: center;
}

.placeholder-tab__icon {
  @include icon-size(var(--icon-size-lg));
}

.placeholder-tab__text {
  font-size: var(--font-size-sm);
}
</style>
