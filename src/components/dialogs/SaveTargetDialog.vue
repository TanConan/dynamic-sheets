<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import AppDialog from "@/components/ui/AppDialog.vue";
import { LOCATION_ICONS } from "@/components/ui/location-icons";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { useSheetTitle } from "@/composables/use-sheet-title";
import { usePersistenceStore, type SaveTarget } from "@/stores/persistence-store";
import { useSheetStore } from "@/stores/sheet-store";

const { t } = useI18n();
const persistence = usePersistenceStore();
const sheetStore = useSheetStore();
const open = useDialogOpen("save-target");
const sheetTitle = useSheetTitle();

const targets = computed(() => [
  { value: "browser" as SaveTarget, icon: LOCATION_ICONS.browser, label: t("saveDialog.browser"), hint: t("saveDialog.browserHint") },
  ...(persistence.canUseFiles ? [{ value: "disk" as SaveTarget, icon: LOCATION_ICONS.disk, label: t("saveDialog.file"), hint: t("saveDialog.fileHint") }] : []),
  ...(persistence.canUseDrive
    ? [{ value: "drive" as SaveTarget, icon: LOCATION_ICONS.drive, label: t("saveDialog.drive"), hint: t("saveDialog.driveHint") }]
    : []),
]);
</script>

<template>
  <AppDialog v-model:open="open" :title="t('saveDialog.title', { name: sheetTitle(sheetStore.sheet.name) })" size="sm">
    <p class="save-target-dialog__question">{{ t("saveDialog.question") }}</p>
    <ul class="save-target-dialog">
      <li v-for="target in targets" :key="target.value">
        <button type="button" class="save-target-dialog__target" @click="persistence.answer(target.value)">
          <component :is="target.icon" class="save-target-dialog__icon" aria-hidden="true" />
          <span class="save-target-dialog__text">
            <span class="save-target-dialog__label">{{ target.label }}</span>
            <span class="save-target-dialog__hint">{{ target.hint }}</span>
          </span>
        </button>
      </li>
    </ul>
  </AppDialog>
</template>

<style lang="scss" scoped>
.save-target-dialog__question {
  margin-bottom: var(--space-md);
  font-size: var(--font-size-sm);
}

.save-target-dialog {
  @include flex(column, flex-start, stretch, var(--space-sm));
  margin: 0;
  padding: 0;
  list-style: none;
}

.save-target-dialog__target {
  @include flex(row, flex-start, center, var(--space-md));
  width: 100%;
  padding: var(--space-md);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  text-align: start;
  transition: border-color var(--duration-fast) var(--easing-standard);

  &:hover {
    border-color: var(--color-primary);
    background: var(--color-surface-hover);
  }
}

.save-target-dialog__icon {
  @include icon-size(var(--icon-size-lg));
  flex-shrink: 0;
  color: var(--color-primary);
}

.save-target-dialog__text {
  @include flex(column, flex-start, stretch, var(--space-2xs));
}

.save-target-dialog__label {
  font-weight: var(--font-weight-semibold);
}

.save-target-dialog__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>
