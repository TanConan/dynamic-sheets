<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import type { RecentFile } from "@/stores/recent-store";
import { usePersistenceStore } from "@/stores/persistence-store";
import IconFile from "~icons/lucide/file";
import IconFilePlus from "~icons/lucide/file-plus";
import IconFolderOpen from "~icons/lucide/folder-open";

defineProps<{
  file: RecentFile;
}>();

const { t } = useI18n();
const persistence = usePersistenceStore();
</script>

<template>
  <section class="reopen-prompt" aria-labelledby="reopen-prompt-title">
    <IconFile class="reopen-prompt__icon" aria-hidden="true" />
    <h2 id="reopen-prompt-title" class="reopen-prompt__title">{{ t("reopen.title", { name: file.name || file.fileName }) }}</h2>
    <p class="reopen-prompt__message">{{ t("reopen.message") }}</p>
    <div class="reopen-prompt__actions">
      <AppButton variant="primary" :icon="IconFile" @click="persistence.reopenFile">{{ t("reopen.open") }}</AppButton>
      <AppButton :icon="IconFolderOpen" @click="persistence.showOpenDialog">{{ t("reopen.other") }}</AppButton>
      <AppButton :icon="IconFilePlus" @click="persistence.newSheet">{{ t("reopen.newSheet") }}</AppButton>
    </div>
  </section>
</template>

<style lang="scss" scoped>
// Shown instead of the sheet after a reload when the last sheet is a file that needs the user's permission again.
.reopen-prompt {
  @include flex(column, center, center, var(--space-md));
  padding: var(--space-xl) var(--space-md);
  background: var(--color-background);
  text-align: center;
}

.reopen-prompt__icon {
  @include icon-size(2.5rem);
  color: var(--color-text-muted);
}

.reopen-prompt__title {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
}

.reopen-prompt__message {
  max-width: 28rem;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.reopen-prompt__actions {
  @include flex(row, center, center, var(--space-sm));
  flex-wrap: wrap;
}
</style>
