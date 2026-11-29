<script lang="ts" setup>
import { useElementSize } from "@vueuse/core";
import { computed, ref, useTemplateRef, watch } from "vue";

import DesignContextMenu, { type DesignMenuTarget } from "@/components/sheet/DesignContextMenu.vue";
import { elementNodeOf, pageGridOf, pointerCell } from "@/components/sheet/sheet-dom";
import SheetPage from "@/components/sheet/SheetPage.vue";
import ContextMenu from "@/components/ui/ContextMenu.vue";
import { useContextMenuTrigger, type ContextMenuRequest } from "@/composables/use-context-menu-trigger";
import { useDesignPointer } from "@/composables/use-design-pointer";
import { useDesignShortcuts } from "@/composables/use-design-shortcuts";
import { useZoomGestures } from "@/composables/use-zoom-gestures";
import { useDesignStore } from "@/stores/design-store";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const editor = useEditorStore();
const design = useDesignStore();
const sheetStore = useSheetStore();

const viewport = useTemplateRef("viewport");
const pages = useTemplateRef("pages");
const contextMenu = useTemplateRef("contextMenu");
const { width } = useElementSize(viewport);

const menuTarget = ref<DesignMenuTarget>({ kind: "space" });

const { pinching } = useZoomGestures(viewport, pages);
useDesignShortcuts();
const { band } = useDesignPointer(viewport);

useContextMenuTrigger(() => (editor.mode === "design" ? viewport.value : null), openContextMenu);

watch(width, (available) => editor.setViewportWidth(available), { immediate: true });

function openContextMenu(request: ContextMenuRequest) {
  const target = request.target instanceof Element ? request.target : null;
  const node = target === null ? null : elementNodeOf(target);
  const elementId = node?.dataset.elementId;
  let position = { x: request.x, y: request.y };

  if (node !== null && elementId !== undefined) {
    if (!design.isSelected(elementId)) {
      design.select(elementId);
    }
    if (request.x === 0 && request.y === 0) {
      const rect = node.getBoundingClientRect();
      position = { x: rect.left, y: rect.bottom };
    }
    menuTarget.value = { kind: "selection" };
  } else {
    const grid = target === null ? null : pageGridOf(target);
    const pageId = grid?.dataset.pageId;
    if (grid !== null && pageId !== undefined) {
      const cell = pointerCell(grid, sheetStore.grid.columns, request);
      menuTarget.value = { kind: "space", pageId, position: { x: Math.floor(cell.x), y: Math.floor(cell.y) } };
    } else {
      menuTarget.value = { kind: "space" };
    }
  }
  void contextMenu.value?.openAt(position);
}

const sheetStyle = computed(() => {
  const { page, grid, palette } = sheetStore.sheet.layout;
  return {
    "--page-width": `${page.width}mm`,
    "--page-height": `${page.height}mm`,
    "--cell-size": `${grid.cellSize}mm`,
    "--sheet-zoom": editor.renderedZoom,
    "--sheet-primary": palette.primary.light,
    "--sheet-accent": palette.accent.light,
    "--sheet-paper": palette.paper.light,
    "--sheet-ink": palette.ink.light,
    "--sheet-border": palette.border.light,
  };
});
</script>

<template>
  <main ref="viewport" class="sheet-view" :class="[`sheet-view--${editor.mode}`, { 'sheet-view--pinching': pinching }]" :style="sheetStyle" data-sheet-viewport>
    <div ref="pages" class="sheet-view__pages" :style="{ zoom: editor.renderedZoom }">
      <SheetPage v-for="(page, index) in sheetStore.pages" :key="page.id" :page="page" :number="index + 1" />
    </div>
    <div
      v-if="band"
      class="sheet-view__band"
      :style="{ left: `${band.left}px`, top: `${band.top}px`, width: `${band.width}px`, height: `${band.height}px` }"
      aria-hidden="true"
    />
    <ContextMenu ref="contextMenu">
      <DesignContextMenu :target="menuTarget" />
    </ContextMenu>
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

// The sheet has its own zoom, so the browser must not resize its text on top of it. Without this, Safari's desktop
// mode on iPad boosts small text and cancels out the zoom: text keeps the same size at every zoom level.
// While pinching, the app zooms and scrolls the sheet itself. Native panning would move the page a second time
// (iOS keeps panning with two fingers under `pan-x pan-y`), so the two scroll positions fight and the page jitters.
// Programmatic scrolling still works with `overflow: hidden`.
.sheet-view--pinching {
  overflow: hidden;
}

.sheet-view__pages {
  @include flex(column, flex-start, safe center, 12mm);
  width: fit-content;
  min-width: 100%;
  margin-inline: auto;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
}

.sheet-view__band {
  position: fixed;
  z-index: 1;
  border: 1px solid var(--color-primary);
  background: color-mix(in oklch, var(--color-primary) 12%, transparent);
  pointer-events: none;
}

// Design mode is marked by a construction-tape frame around every page. The mask cuts out the page area,
// so the tape is only painted outside the page and never covers its content or changes the layout.
.sheet-view--design :deep(.sheet-page__paper)::before {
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
