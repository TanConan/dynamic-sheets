<script lang="ts" setup>
import { computed, shallowRef, useId, watch } from "vue";
import { useI18n } from "vue-i18n";

import SelectionFrame from "@/components/sheet/SelectionFrame.vue";
import SheetElement from "@/components/sheet/SheetElement.vue";
import { gridAreaOf, type Position } from "@/model/layout";
import type { Page } from "@/model/sheet";
import { useDesignStore } from "@/stores/design-store";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  page: Page;
  number: number;
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const editor = useEditorStore();
const design = useDesignStore();

const nameId = useId();
const fallbackName = computed(() => t("sheet.page", { number: props.number }));
const showsName = computed(() => props.page.showName && props.page.name !== "");

const elementsInReadingOrder = computed(() => props.page.elements.toSorted((a, b) => a.y - b.y || a.x - b.x));
const selectedElements = computed(() => (editor.mode === "design" ? props.page.elements.filter((element) => design.isSelected(element.id)) : []));
const linkedElements = computed(() => {
  if (editor.mode !== "design") {
    return [];
  }
  const selected = sheetStore.elements.filter((element) => design.isSelected(element.id));
  const selectedIds = new Set(selected.map((element) => element.id));
  const targetIds = new Set(selected.flatMap((element) => (element.type === "label" && element.for !== null ? [element.for] : [])));
  return props.page.elements.filter(
    (element) =>
      !selectedIds.has(element.id) && (targetIds.has(element.id) || (element.type === "label" && element.for !== null && selectedIds.has(element.for))),
  );
});
const resizable = computed(() => design.singleSelection !== undefined && design.gesture?.kind !== "move");
const spotlight = computed(() => (design.gesture?.pageId === props.page.id ? design.gesture.pointer : undefined));
const lastSpotlight = shallowRef<Position>();
watch(spotlight, (position) => {
  if (position !== undefined) {
    lastSpotlight.value = position;
  }
});

const gridStyle = computed(() => ({
  "--columns": sheetStore.grid.columns,
  "--rows": sheetStore.grid.rows,
  ...(lastSpotlight.value === undefined ? {} : { "--spotlight-x": lastSpotlight.value.x, "--spotlight-y": lastSpotlight.value.y }),
}));
</script>

<template>
  <section class="sheet-page" :aria-labelledby="showsName ? nameId : undefined" :aria-label="showsName ? undefined : page.name || fallbackName">
    <h2 v-if="showsName" :id="nameId" class="sheet-page__name">{{ page.name }}</h2>
    <div class="sheet-page__paper">
      <div
        class="sheet-page__grid"
        :class="{ 'sheet-page__grid--spotlight': spotlight !== undefined }"
        :style="gridStyle"
        :data-page-id="page.id"
        :role="editor.mode === 'design' ? 'listbox' : undefined"
        :aria-multiselectable="editor.mode === 'design' ? true : undefined"
        :aria-label="editor.mode === 'design' ? page.name || fallbackName : undefined"
      >
        <SheetElement v-for="element in elementsInReadingOrder" :key="element.id" :element="element" />
        <div
          v-for="element in linkedElements"
          :key="`linked-${element.id}`"
          class="sheet-page__linked"
          :style="{ gridArea: gridAreaOf(design.rectOf(element)) }"
          aria-hidden="true"
        />
        <SelectionFrame
          v-for="element in selectedElements"
          :key="`selection-${element.id}`"
          :element="element"
          :rect="design.rectOf(element)"
          :resizable="resizable"
          :captioned="design.singleSelection?.id === element.id"
        />
      </div>
    </div>
  </section>
</template>

<style lang="scss" scoped>
// The gap leaves room for the construction-tape frame of design mode between the name and the paper.
.sheet-page {
  @include flex(column, flex-start, flex-start, 4mm);
}

// The name keeps its size on screen at every zoom level and is cut off at the page width.
.sheet-page__name {
  @include truncate;
  max-width: calc(var(--page-width) * var(--sheet-zoom, 1));
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  zoom: calc(1 / var(--sheet-zoom, 1));
}

// A selected label lightly marks the element it belongs to, and a selected element its labels. The mark sits below the
// selection frames but above all elements.
.sheet-page__linked {
  z-index: 2147483645;
  outline: calc(1.5px / var(--sheet-zoom, 1)) dashed color-mix(in oklch, var(--color-primary) 70%, transparent);
  background: color-mix(in oklch, var(--color-primary) 8%, transparent);
  pointer-events: none;
}

.sheet-page__paper {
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

// `isolation` keeps elements with a negative z-index above the page background.
// Safari never shrinks text below ~9 px when an element declares the same font size as its parent – it treats that
// size as not set by the page and applies its "smart minimum". With the sheet zoomed out, elements at exactly the
// default size (12 pt = 16 px) then stayed large. The grid's size is a hair off every size an element can declare
// (multiples of 0.5 pt), so no element ever matches it; elements without their own size inherit it unnoticed.
.sheet-page__grid {
  position: relative;
  isolation: isolate;
  display: grid;
  font-size: calc(1rem + 0.01px);
  grid-template-columns: repeat(var(--columns), var(--cell-size));
  grid-template-rows: repeat(var(--rows), var(--cell-size));

  // While an element is moved or resized, the grid shows up in a circle around the pointer and fades out to its edge.
  &::after {
    --line-width: calc(1px / var(--sheet-zoom, 1));
    --line-color: color-mix(in oklch, var(--sheet-primary) 45%, transparent);

    content: "";
    position: absolute;
    inset: 0 calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) 0;
    z-index: 2147483647;
    background-image:
      linear-gradient(to right, var(--line-color) var(--line-width), transparent 0),
      linear-gradient(to bottom, var(--line-color) var(--line-width), transparent 0);
    background-size: var(--cell-size) var(--cell-size);
    mask-image: radial-gradient(
      circle calc(140px / var(--sheet-zoom, 1)) at calc(var(--spotlight-x, 0) * var(--cell-size)) calc(var(--spotlight-y, 0) * var(--cell-size)),
      #000 25%,
      transparent
    );
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--duration-base) var(--easing-standard);
  }

  &--spotlight::after {
    opacity: 1;
    transition-duration: var(--duration-fast);
  }
}
</style>
