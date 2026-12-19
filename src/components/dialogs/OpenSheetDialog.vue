<script lang="ts" setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { LOCATION_ICONS } from "@/components/ui/location-icons";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { useSheetTitle } from "@/composables/use-sheet-title";
import { useOpenModel } from "@/composables/use-open-model";
import { sameLocation, type SheetLocation } from "@/persistence/locations";
import { usePersistenceStore, type OpenableSheet } from "@/stores/persistence-store";
import IconFolderOpen from "~icons/lucide/folder-open";
import IconList from "~icons/lucide/list";
import IconTrash from "~icons/lucide/trash-2";
import IconX from "~icons/lucide/x";

const { t, locale } = useI18n();
const persistence = usePersistenceStore();
const open = useDialogOpen("open");

type LocationFilter = "all" | SheetLocation["kind"];

const filter = ref<LocationFilter>("all");
const filterOptions = computed<ChoiceOption<LocationFilter>[]>(() => [
  { value: "all", label: t("openDialog.all"), icon: IconList },
  { value: "browser", label: t("openDialog.browser"), icon: LOCATION_ICONS.browser },
  ...(persistence.canUseFiles ? [{ value: "disk" as const, label: t("openDialog.disk"), icon: LOCATION_ICONS.disk }] : []),
  ...(persistence.canUseDrive ? [{ value: "drive" as const, label: t("openDialog.drive"), icon: LOCATION_ICONS.drive }] : []),
]);
const shownSheets = computed(() =>
  filter.value === "all" ? persistence.openable : persistence.openable.filter((sheet) => sheet.location.kind === filter.value),
);

const sheetToDelete = ref<OpenableSheet | null>(null);
const confirmingDelete = useOpenModel(
  () => sheetToDelete.value !== null,
  () => (sheetToDelete.value = null),
);

const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }));

const sheetTitle = useSheetTitle();

function nameOf(sheet: OpenableSheet) {
  return sheetTitle(sheet.name);
}

function detailOf(sheet: OpenableSheet) {
  switch (sheet.location.kind) {
    case "browser":
      return t("openDialog.inBrowser");
    case "disk":
      return sheet.fileName || t("openDialog.onDevice");
    case "drive":
      return sheet.fileName || t("openDialog.onDrive");
  }
}

function isCurrent(sheet: OpenableSheet) {
  return sameLocation(sheet.location, persistence.location);
}

function remove(sheet: OpenableSheet) {
  if (sheet.location.kind === "browser") {
    sheetToDelete.value = sheet;
  } else {
    void persistence.removeOpenable(sheet.location);
  }
}

function confirmDelete() {
  if (sheetToDelete.value !== null) {
    void persistence.removeOpenable(sheetToDelete.value.location);
  }
  sheetToDelete.value = null;
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('openDialog.title')">
    <div class="open-sheet-dialog">
      <span class="open-sheet-dialog__sources">
        <AppButton :icon="IconFolderOpen" @click="persistence.openFile">{{ t("openDialog.openFile") }}</AppButton>
        <AppButton v-if="persistence.canUseDrive" :icon="LOCATION_ICONS.drive" @click="persistence.openFromDrive">{{
          t("openDialog.openFromDrive")
        }}</AppButton>
      </span>

      <section class="open-sheet-dialog__recent" :aria-label="t('openDialog.recent')">
        <header class="open-sheet-dialog__header">
          <h3 class="open-sheet-dialog__heading">{{ t("openDialog.recent") }}</h3>
          <SegmentedControl v-if="filterOptions.length > 2" v-model="filter" :label="t('openDialog.filter')" :options="filterOptions" />
        </header>
        <p v-if="shownSheets.length === 0" class="open-sheet-dialog__empty">{{ t("openDialog.empty") }}</p>
        <ul v-else class="open-sheet-dialog__list">
          <li v-for="sheet in shownSheets" :key="`${sheet.location.kind}:${sheet.location.id}`" class="open-sheet-dialog__item">
            <button type="button" class="open-sheet-dialog__open" @click="persistence.openSheet(sheet.location)">
              <component :is="LOCATION_ICONS[sheet.location.kind]" class="open-sheet-dialog__icon" aria-hidden="true" />
              <span class="open-sheet-dialog__text">
                <span class="open-sheet-dialog__name">{{ nameOf(sheet) }}</span>
                <span class="open-sheet-dialog__detail">
                  {{ detailOf(sheet) }}
                  · {{ dateFormat.format(sheet.usedAt) }}
                </span>
              </span>
            </button>
            <span v-if="isCurrent(sheet)" class="open-sheet-dialog__current">{{ t("openDialog.current") }}</span>
            <IconButton
              v-else
              :icon="sheet.location.kind === 'browser' ? IconTrash : IconX"
              :label="sheet.location.kind === 'browser' ? t('openDialog.delete', { name: nameOf(sheet) }) : t('openDialog.remove', { name: nameOf(sheet) })"
              :variant="sheet.location.kind === 'browser' ? 'danger' : 'ghost'"
              size="sm"
              @click="remove(sheet)"
            />
          </li>
        </ul>
      </section>
    </div>

    <ConfirmDialog
      v-model:open="confirmingDelete"
      :title="t('openDialog.deleteTitle')"
      :message="t('openDialog.deleteMessage', { name: sheetToDelete ? nameOf(sheetToDelete) : '' })"
      :confirm-label="t('openDialog.deleteConfirm')"
      :cancel-label="t('common.cancel')"
      @confirm="confirmDelete"
    />
  </AppDialog>
</template>

<style lang="scss" scoped>
.open-sheet-dialog {
  @include flex(column, flex-start, stretch, var(--space-lg));
}

// The ways to open a sheet that is not in the list yet: a file and (when configured) Google Drive.
.open-sheet-dialog__sources {
  @include flex(row, flex-start, center, var(--space-sm));
  flex-wrap: wrap;
}

.open-sheet-dialog__header {
  @include flex(row, space-between, center, var(--space-sm));
  flex-wrap: wrap;
  margin-bottom: var(--space-xs);
}

.open-sheet-dialog__heading {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.open-sheet-dialog__empty {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.open-sheet-dialog__list {
  @include flex(column, flex-start, stretch, var(--space-2xs));
  margin: 0;
  padding: 0;
  list-style: none;
}

.open-sheet-dialog__item {
  @include flex(row, flex-start, center, var(--space-xs));
  border-radius: var(--radius-md);

  &:hover {
    background: var(--color-surface-hover);
  }
}

.open-sheet-dialog__open {
  @include flex(row, flex-start, center, var(--space-sm));
  flex: 1;
  min-width: 0;
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-md);
  text-align: start;
}

.open-sheet-dialog__icon {
  @include icon-size(var(--icon-size-md));
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.open-sheet-dialog__text {
  @include flex(column, flex-start, stretch);
  min-width: 0;
}

.open-sheet-dialog__name {
  @include truncate;
  font-weight: var(--font-weight-medium);
}

.open-sheet-dialog__detail {
  @include truncate;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.open-sheet-dialog__current {
  flex-shrink: 0;
  padding: 0 var(--space-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
