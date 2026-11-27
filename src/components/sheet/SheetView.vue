<script lang="ts" setup>
import { useElementSize } from "@vueuse/core";
import { computed, useTemplateRef, watch } from "vue";

import EditingActions from "@/components/sheet/EditingActions.vue";
import SheetPage from "@/components/sheet/SheetPage.vue";
import { useZoomGestures } from "@/composables/use-zoom-gestures";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const editor = useEditorStore();
const sheetStore = useSheetStore();

const viewport = useTemplateRef("viewport");
const pages = useTemplateRef("pages");
const { width } = useElementSize(viewport);

useZoomGestures(viewport, pages);

watch(width, (available) => editor.setViewportWidth(available), { immediate: true });

const sheetStyle = computed(() => {
  const { page, grid, palette } = sheetStore.sheet.layout;
  return {
    "--page-width": `${page.width}mm`,
    "--page-height": `${page.height}mm`,
    "--cell-size": `${grid.cellSize}mm`,
    "--sheet-zoom": editor.zoom,
    "--sheet-primary": palette.primary.light,
    "--sheet-accent": palette.accent.light,
    "--sheet-paper": palette.paper.light,
    "--sheet-ink": palette.ink.light,
    "--sheet-border": palette.border.light,
  };
});
</script>

<template>
  <main ref="viewport" class="sheet-view" :class="`sheet-view--${editor.mode}`" :style="sheetStyle">
    <div ref="pages" class="sheet-view__pages" :style="{ zoom: editor.zoom }">
      <SheetPage v-for="(page, index) in sheetStore.pages" :key="page.id" :page="page" :number="index + 1" />
    </div>
    <EditingActions />
  </main>
</template>

<style lang="scss" scoped>
.sheet-view {
  overflow: auto;
  padding: var(--space-md) var(--space-sm);
  background: var(--color-background);

  @include respond-to(sm) {
    padding: var(--space-xl) var(--space-lg);
  }
}

// Keeps the caret of an edited textarea clear of the Save/Discard bar when the browser scrolls it into view.
.sheet-view:has(:deep(.textarea-element__input)) {
  scroll-padding-bottom: calc(var(--control-height) + 2 * var(--space-sm) + var(--space-md));
}

.sheet-view__pages {
  @include flex(column, flex-start, safe center, 12mm);
  width: fit-content;
  min-width: 100%;
  margin-inline: auto;
}

// Design mode is marked by a construction-tape frame around every page. The mask cuts out the page area,
// so the tape is only painted outside the page and never covers its content or changes the layout.
.sheet-view--design :deep(.sheet-page)::before {
  --tape-width: 3mm;
  --tape-stripe: 2.5mm;

  content: "";
  position: absolute;
  inset: calc(-1 * var(--tape-width));
  padding: var(--tape-width);
  border-radius: calc(var(--page-radius) + var(--tape-width));
  background: repeating-linear-gradient(
    -45deg,
    var(--color-caution) 0 var(--tape-stripe),
    var(--color-caution-contrast) var(--tape-stripe) calc(2 * var(--tape-stripe))
  );
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
  pointer-events: none;
}
</style>
