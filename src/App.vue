<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import IconFileText from "~icons/lucide/file-text";

const { t } = useI18n();
</script>

<template>
  <main class="app">
    <IconFileText class="app__icon" />
    <h1 class="app__title">{{ t("app.name") }}</h1>
  </main>
</template>

<style lang="scss" scoped>
.app {
  @include flex(column, center, center, var(--space-md));
  min-height: 100dvh;
  padding: var(--space-md);
}

.app__icon {
  font-size: var(--font-size-2xl);
  color: var(--color-primary);
}

.app__title {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);

  @include respond-to(sm) {
    font-size: var(--font-size-2xl);
  }
}
</style>
