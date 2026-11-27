<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import SheetElement from "@/components/sheet/SheetElement.vue";
import type { Page } from "@/model/sheet";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  page: Page;
  number: number;
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();

const elementsInReadingOrder = computed(() => props.page.elements.toSorted((a, b) => a.y - b.y || a.x - b.x));
</script>

<template>
  <section class="sheet-page" :aria-label="t('sheet.page', { number })">
    <div class="sheet-page__grid" :style="{ '--columns': sheetStore.grid.columns, '--rows': sheetStore.grid.rows }">
      <SheetElement v-for="element in elementsInReadingOrder" :key="element.id" :element="element" />
    </div>
  </section>
</template>

<style lang="scss" scoped>
.sheet-page {
  --page-radius: 1.5mm;

  position: relative;
  display: grid;
  place-content: center;
  flex-shrink: 0;
  width: var(--page-width);
  height: var(--page-height);
  border-radius: var(--page-radius);
  background: var(--sheet-paper);
  color: var(--sheet-ink);
  box-shadow: var(--shadow-lg);
}

.sheet-page__grid {
  display: grid;
  grid-template-columns: repeat(var(--columns), var(--cell-size));
  grid-template-rows: repeat(var(--rows), var(--cell-size));
}
</style>
