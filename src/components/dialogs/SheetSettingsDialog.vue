<script lang="ts" setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import ColorField from "@/components/ui/ColorField.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import IconButton from "@/components/ui/IconButton.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import {
  matchOrientedPageSizePreset,
  orientPageSize,
  pageOrientation,
  pageSizePresets,
  type PageOrientation,
  type PageSizePreset,
  type Page,
  type PaletteRole,
} from "@/model/sheet";
import { useDialogStore } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconArrowDown from "~icons/lucide/arrow-down";
import IconArrowUp from "~icons/lucide/arrow-up";
import IconPlus from "~icons/lucide/plus";
import IconRectangleHorizontal from "~icons/lucide/rectangle-horizontal";
import IconRectangleVertical from "~icons/lucide/rectangle-vertical";
import IconTrash from "~icons/lucide/trash";

type PageSizeChoice = PageSizePreset | "custom";

const MIN_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 2000;
const MIN_CELL_SIZE = 1;
const MAX_CELL_SIZE = 50;
const PALETTE_ROLES: readonly PaletteRole[] = ["primary", "accent", "paper", "ink", "border"];

const { t } = useI18n();
const dialogs = useDialogStore();
const sheetStore = useSheetStore();

const open = computed({
  get: () => dialogs.isOpen("sheet-settings"),
  set: (value: boolean) => {
    if (!value) {
      dialogs.requestClose();
    }
  },
});

const page = computed(() => sheetStore.sheet.layout.page);

const sizeChoice = computed({
  get: (): PageSizeChoice => matchOrientedPageSizePreset(page.value) ?? "custom",
  set: (choice: PageSizeChoice) => {
    if (choice !== "custom") {
      sheetStore.setPageSize(orientPageSize(pageSizePresets[choice], pageOrientation(page.value)));
    }
  },
});

const orientation = computed({
  get: () => pageOrientation(page.value),
  set: (value: PageOrientation) => sheetStore.setPageSize(orientPageSize(page.value, value)),
});

function pageDimension(key: "width" | "height") {
  return computed({
    get: () => page.value[key],
    set: (value: number) => sheetStore.setPageSize({ ...page.value, [key]: clamp(value, MIN_PAGE_SIZE, MAX_PAGE_SIZE) }),
  });
}

const width = pageDimension("width");
const height = pageDimension("height");

const cellSize = computed({
  get: () => sheetStore.sheet.layout.grid.cellSize,
  set: (value: number) => sheetStore.setCellSize(clamp(value, MIN_CELL_SIZE, MAX_CELL_SIZE)),
});

const sizeOptions = computed<ChoiceOption<PageSizeChoice>[]>(() => [
  ...(Object.keys(pageSizePresets) as PageSizePreset[]).map((preset) => ({ value: preset, label: t(`sheetSettings.presets.${preset}`) })),
  { value: "custom", label: t("sheetSettings.custom") },
]);

const orientationOptions = computed<ChoiceOption<PageOrientation>[]>(() => [
  { value: "portrait", label: t("sheetSettings.portrait"), icon: IconRectangleVertical },
  { value: "landscape", label: t("sheetSettings.landscape"), icon: IconRectangleHorizontal },
]);

function paletteColor(role: PaletteRole) {
  return computed({
    get: () => sheetStore.sheet.layout.palette[role].light,
    set: (light: string) => sheetStore.setPaletteColor(role, { ...sheetStore.sheet.layout.palette[role], light }),
  });
}

const colors = Object.fromEntries(PALETTE_ROLES.map((role) => [role, paletteColor(role)])) as Record<PaletteRole, ReturnType<typeof paletteColor>>;

const pageToRemove = ref<Page | null>(null);

const confirmingPageRemoval = computed({
  get: () => pageToRemove.value !== null,
  set: (value: boolean) => {
    if (!value) {
      pageToRemove.value = null;
    }
  },
});

function requestPageRemoval(sheetPage: Page) {
  if (sheetPage.elements.length === 0) {
    sheetStore.removePage(sheetPage.id);
  } else {
    pageToRemove.value = sheetPage;
  }
}

function confirmPageRemoval() {
  if (pageToRemove.value !== null) {
    sheetStore.removePage(pageToRemove.value.id);
  }
  pageToRemove.value = null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
</script>

<template>
  <AppDialog v-model:open="open" guarded @close-request="dialogs.requestClose" :title="t('sheetSettings.title')">
    <div class="sheet-settings">
      <FieldGroup :legend="t('sheetSettings.page')" :columns="2">
        <SelectField v-model="sizeChoice" :label="t('sheetSettings.size')" :options="sizeOptions" />
        <ChoiceField v-model="orientation" :label="t('sheetSettings.orientation')" :options="orientationOptions" icon-only />
        <NumberField v-model="width" :label="t('sheetSettings.width')" unit="mm" :min="MIN_PAGE_SIZE" :max="MAX_PAGE_SIZE" :step="0.1" lazy />
        <NumberField v-model="height" :label="t('sheetSettings.height')" unit="mm" :min="MIN_PAGE_SIZE" :max="MAX_PAGE_SIZE" :step="0.1" lazy />
      </FieldGroup>

      <FieldGroup :legend="t('sheetSettings.grid')">
        <NumberField
          v-model="cellSize"
          :label="t('sheetSettings.cellSize')"
          :hint="t('sheetSettings.cellCount', { columns: sheetStore.grid.columns, rows: sheetStore.grid.rows })"
          unit="mm"
          :min="MIN_CELL_SIZE"
          :max="MAX_CELL_SIZE"
          :step="0.5"
          lazy
        />
      </FieldGroup>

      <FieldGroup :legend="t('sheetSettings.pages')">
        <ol class="sheet-settings__pages">
          <li v-for="(sheetPage, index) in sheetStore.pages" :key="sheetPage.id" class="sheet-settings__page">
            <TextField
              class="sheet-settings__page-name"
              :model-value="sheetPage.name"
              :label="t('sheetSettings.pageName', { number: index + 1 })"
              hide-label
              @update:model-value="sheetStore.renamePage(sheetPage.id, $event)"
            />
            <IconButton
              :icon="IconArrowUp"
              :label="t('common.moveUp')"
              size="sm"
              :disabled="index === 0"
              @click="sheetStore.movePage(sheetPage.id, index - 1)"
            />
            <IconButton
              :icon="IconArrowDown"
              :label="t('common.moveDown')"
              size="sm"
              :disabled="index === sheetStore.pages.length - 1"
              @click="sheetStore.movePage(sheetPage.id, index + 1)"
            />
            <IconButton
              :icon="IconTrash"
              :label="t('sheetSettings.removePage')"
              size="sm"
              variant="danger"
              :disabled="sheetStore.pages.length === 1"
              @click="requestPageRemoval(sheetPage)"
            />
            <CheckboxField
              class="sheet-settings__page-visibility"
              :model-value="sheetPage.showName"
              :label="t('sheetSettings.showPageName')"
              variant="switch"
              @update:model-value="sheetStore.setPageNameVisible(sheetPage.id, $event)"
            />
            <span class="sheet-settings__page-count">{{ t("sheetSettings.elementCount", sheetPage.elements.length) }}</span>
          </li>
        </ol>
        <AppButton class="sheet-settings__add-page" :icon="IconPlus" @click="sheetStore.addPage">{{ t("sheetSettings.addPage") }}</AppButton>
      </FieldGroup>

      <FieldGroup :legend="t('sheetSettings.colors')" :columns="2">
        <ColorField v-for="role in PALETTE_ROLES" :key="role" v-model="colors[role].value" :label="t(`sheetSettings.palette.${role}`)" />
      </FieldGroup>
    </div>

    <ConfirmDialog
      v-model:open="confirmingPageRemoval"
      :title="t('sheetSettings.confirmRemovePageTitle')"
      :message="t('sheetSettings.confirmRemovePage', pageToRemove?.elements.length ?? 0)"
      :confirm-label="t('sheetSettings.removePage')"
      :cancel-label="t('common.cancel')"
      @confirm="confirmPageRemoval"
    />

    <template #footer>
      <AppButton variant="primary" @click="dialogs.done">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.sheet-settings {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

// All rows share the columns, so the name fields line up. Each page takes two lines: the name with its
// actions, then the name switch and the element count.
.sheet-settings__pages {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(3, auto);
  column-gap: var(--space-2xs);
}

.sheet-settings__page {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  row-gap: var(--space-xs);
  padding-block: var(--space-sm);
  border-bottom: 1px solid var(--color-border);
}

.sheet-settings__page-visibility {
  grid-column: 1;
}

.sheet-settings__page-count {
  grid-column: 2 / -1;
  justify-self: end;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.sheet-settings__add-page {
  justify-self: start;
}
</style>
