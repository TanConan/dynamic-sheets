<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import NumberField from "@/components/ui/NumberField.vue";
import type { SheetElement } from "@/model/elements";
import type { Rect } from "@/model/layout";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: SheetElement;
}>();

const { t } = useI18n();
const configuration = useConfigurationStore();
const sheetStore = useSheetStore();

function rectProperty(key: keyof Rect, offset = 0) {
  return computed({
    get: () => props.element[key] + offset,
    set: (value: number) => {
      const { x, y, w, h } = props.element;
      configuration.resizeElement(props.element.id, { x, y, w, h, [key]: value - offset });
    },
  });
}

const column = rectProperty("x", 1);
const row = rectProperty("y", 1);
const width = rectProperty("w");
const height = rectProperty("h");
</script>

<template>
  <NumberField v-model="column" :label="t('elementDialog.column')" :min="1" :max="sheetStore.grid.columns" />
  <NumberField v-model="row" :label="t('elementDialog.row')" :min="1" :max="sheetStore.grid.rows" />
  <NumberField v-model="width" :label="t('elementDialog.width')" :unit="t('elementDialog.cells')" :min="1" :max="sheetStore.grid.columns" />
  <NumberField v-model="height" :label="t('elementDialog.height')" :unit="t('elementDialog.cells')" :min="1" :max="sheetStore.grid.rows" />
</template>
