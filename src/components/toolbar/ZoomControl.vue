<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import IconButton from "@/components/ui/IconButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import MenuSeparator from "@/components/ui/MenuSeparator.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import { MAX_ZOOM, MIN_ZOOM, useEditorStore } from "@/stores/editor-store";
import IconMoveHorizontal from "~icons/lucide/move-horizontal";
import IconZoomIn from "~icons/lucide/zoom-in";
import IconZoomOut from "~icons/lucide/zoom-out";

const PRESETS = [0.5, 0.75, 1, 1.5, 2] as const;

const { t, locale } = useI18n();
const editor = useEditorStore();

const percent = computed(() => new Intl.NumberFormat(locale.value, { style: "percent" }));
</script>

<template>
  <div class="zoom-control" role="group" :aria-label="t('toolbar.zoom')">
    <IconButton :icon="IconZoomOut" :label="t('toolbar.zoomOut')" size="sm" :disabled="editor.zoom <= MIN_ZOOM" @click="editor.zoomOut" />
    <PopoverMenu align="end">
      <template #trigger="{ trigger }">
        <button v-bind="trigger" type="button" class="zoom-control__value" :aria-label="t('toolbar.zoomLevel', { zoom: percent.format(editor.zoom) })">
          {{ percent.format(editor.zoom) }}
        </button>
      </template>
      <MenuItem :icon="IconMoveHorizontal" @select="editor.fitWidth">{{ t("toolbar.fitWidth") }}</MenuItem>
      <MenuSeparator />
      <MenuItem v-for="preset in PRESETS" :key="preset" @select="editor.setZoom(preset)">{{ percent.format(preset) }}</MenuItem>
    </PopoverMenu>
    <IconButton :icon="IconZoomIn" :label="t('toolbar.zoomIn')" size="sm" :disabled="editor.zoom >= MAX_ZOOM" @click="editor.zoomIn" />
  </div>
</template>

<style lang="scss" scoped>
.zoom-control {
  @include flex(row, flex-start, center, var(--space-2xs));
}

.zoom-control__value {
  min-width: 3.5rem;
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;

  &:hover {
    background: var(--color-surface-hover);
  }
}
</style>
