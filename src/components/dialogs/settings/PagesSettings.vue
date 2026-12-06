<script lang="ts" setup>
import { ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import TextField from "@/components/ui/TextField.vue";
import { useHighlight } from "@/composables/use-highlight";
import { useOpenModel } from "@/composables/use-open-model";
import type { Page } from "@/model/sheet";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconPlus from "~icons/lucide/plus";
import IconTrash from "~icons/lucide/trash";

const props = defineProps<{
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const root = useTemplateRef("root");
const configuration = useConfigurationStore();
const sheetStore = useSheetStore();

useHighlight(root, () => props.highlight);

const pageToRemove = ref<Page | null>(null);

const confirmingPageRemoval = useOpenModel(
  () => pageToRemove.value !== null,
  () => (pageToRemove.value = null),
);

function requestPageRemoval(sheetPage: Page) {
  if (sheetPage.elements.length === 0) {
    configuration.removePage(sheetPage.id);
  } else {
    pageToRemove.value = sheetPage;
  }
}

function confirmPageRemoval() {
  if (pageToRemove.value !== null) {
    configuration.removePage(pageToRemove.value.id);
  }
  pageToRemove.value = null;
}
</script>

<template>
  <div ref="root" class="pages-settings">
    <ol class="pages-settings__pages" :aria-label="t('sheetSettings.pages')">
      <li v-for="(sheetPage, index) in sheetStore.pages" :key="sheetPage.id" class="pages-settings__page" data-reorder-item :data-highlight-key="sheetPage.id">
        <TextField
          class="pages-settings__page-name"
          :model-value="sheetPage.name"
          :label="t('sheetSettings.pageName', { number: index + 1 })"
          hide-label
          @update:model-value="configuration.renamePage(sheetPage.id, $event)"
        />
        <ReorderHandle :index="index" :count="sheetStore.pages.length" :label="sheetPage.name" @move="configuration.movePage(sheetPage.id, $event)" />
        <IconButton
          :icon="IconTrash"
          :label="t('sheetSettings.removePage')"
          size="sm"
          variant="danger"
          :disabled="sheetStore.pages.length === 1"
          @click="requestPageRemoval(sheetPage)"
        />
        <CheckboxField
          class="pages-settings__page-visibility"
          :model-value="sheetPage.showName"
          :label="t('sheetSettings.showPageName')"
          variant="switch"
          @update:model-value="configuration.setPageNameVisible(sheetPage.id, $event)"
        />
        <span class="pages-settings__page-count">{{ t("sheetSettings.elementCount", sheetPage.elements.length) }}</span>
      </li>
    </ol>
    <AppButton class="pages-settings__add-page" :icon="IconPlus" @click="configuration.addPage">{{ t("sheetSettings.addPage") }}</AppButton>

    <ConfirmDialog
      v-model:open="confirmingPageRemoval"
      :title="t('sheetSettings.confirmRemovePageTitle')"
      :message="t('sheetSettings.confirmRemovePage', pageToRemove?.elements.length ?? 0)"
      :confirm-label="t('sheetSettings.removePage')"
      :cancel-label="t('common.cancel')"
      @confirm="confirmPageRemoval"
    />
  </div>
</template>

<style lang="scss" scoped>
.pages-settings {
  @include flex(column, flex-start, stretch, var(--space-md));
}

// All rows share the columns, so the name fields line up. Each page takes two lines: the name with its
// actions, then the name switch and the element count.
.pages-settings__pages {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(2, auto);
  column-gap: var(--space-2xs);
}

.pages-settings__page {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  row-gap: var(--space-xs);
  padding-block: var(--space-sm);
  border-bottom: 1px solid var(--color-border);
}

.pages-settings__page-visibility {
  grid-column: 1;
}

.pages-settings__page-count {
  grid-column: 2 / -1;
  justify-self: end;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.pages-settings__add-page {
  align-self: flex-start;
}
</style>
