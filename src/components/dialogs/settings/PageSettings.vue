<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import ChoiceField from "@/components/ui/ChoiceField.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useHighlight } from "@/composables/use-highlight";
import { matchOrientedPageSizePreset, orientPageSize, pageOrientation, pageSizePresets, type PageOrientation, type PageSizePreset } from "@/model/sheet";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconRectangleHorizontal from "~icons/lucide/rectangle-horizontal";
import IconRectangleVertical from "~icons/lucide/rectangle-vertical";

type PageSizeChoice = PageSizePreset | "custom";

const MIN_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 2000;
const MIN_CELL_SIZE = 1;
const MAX_CELL_SIZE = 50;

const props = defineProps<{
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const configuration = useConfigurationStore();
const sheetStore = useSheetStore();

const root = useTemplateRef("root");

useHighlight(root, () => props.highlight);

const page = computed(() => sheetStore.sheet.layout.page);

const sizeChoice = computed({
  get: (): PageSizeChoice => matchOrientedPageSizePreset(page.value) ?? "custom",
  set: (choice: PageSizeChoice) => {
    if (choice !== "custom") {
      configuration.setPageSize(orientPageSize(pageSizePresets[choice], pageOrientation(page.value)));
    }
  },
});

const orientation = computed({
  get: () => pageOrientation(page.value),
  set: (value: PageOrientation) => configuration.setPageSize(orientPageSize(page.value, value)),
});

function pageDimension(key: "width" | "height") {
  return computed({
    get: () => page.value[key],
    set: (value: number) => configuration.setPageSize({ ...page.value, [key]: value }),
  });
}

const width = pageDimension("width");
const height = pageDimension("height");

const cellSize = computed({
  get: () => sheetStore.sheet.layout.grid.cellSize,
  set: (value: number) => configuration.setCellSize(value),
});

const sizeOptions = computed<ChoiceOption<PageSizeChoice>[]>(() => [
  ...(Object.keys(pageSizePresets) as PageSizePreset[]).map((preset) => ({ value: preset, label: t(`sheetSettings.presets.${preset}`) })),
  { value: "custom", label: t("sheetSettings.custom") },
]);

const orientationOptions = computed<ChoiceOption<PageOrientation>[]>(() => [
  { value: "portrait", label: t("sheetSettings.portrait"), icon: IconRectangleVertical },
  { value: "landscape", label: t("sheetSettings.landscape"), icon: IconRectangleHorizontal },
]);
</script>

<template>
  <div ref="root" class="page-settings">
    <FieldGroup :legend="t('sheetSettings.pageSize')" :columns="2" highlight-key="pageSize">
      <SelectField v-model="sizeChoice" :label="t('sheetSettings.size')" :options="sizeOptions" />
      <ChoiceField v-model="orientation" :label="t('sheetSettings.orientation')" :options="orientationOptions" icon-only />
      <NumberField v-model="width" :label="t('sheetSettings.width')" unit="mm" :min="MIN_PAGE_SIZE" :max="MAX_PAGE_SIZE" :step="0.1" lazy />
      <NumberField v-model="height" :label="t('sheetSettings.height')" unit="mm" :min="MIN_PAGE_SIZE" :max="MAX_PAGE_SIZE" :step="0.1" lazy />
    </FieldGroup>

    <FieldGroup :legend="t('sheetSettings.grid')">
      <NumberField
        v-model="cellSize"
        data-highlight-key="cellSize"
        :label="t('sheetSettings.cellSize')"
        :hint="t('sheetSettings.cellCount', { columns: sheetStore.grid.columns, rows: sheetStore.grid.rows })"
        unit="mm"
        :min="MIN_CELL_SIZE"
        :max="MAX_CELL_SIZE"
        :step="0.5"
        lazy
      />
    </FieldGroup>
  </div>
</template>

<style lang="scss" scoped>
.page-settings {
  @include flex(column, flex-start, stretch, var(--space-xl));
}
</style>
