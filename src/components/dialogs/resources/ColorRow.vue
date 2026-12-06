<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import { darkColor, isThemeColorKey, type SheetColor } from "@/model/sheet-colors";
import type { Span } from "@/script";

defineProps<{
  color: SheetColor;
  highlights: readonly Span[];
}>();

const emit = defineEmits<{
  edit: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
</script>

<template>
  <li class="color-row">
    <span class="color-row__swatches">
      <ColorSwatch class="color-row__swatch" :color="color.light" :label="t('colorsTab.light')" />
      <ColorSwatch class="color-row__swatch" :color="darkColor(color)" :label="color.dark ? t('colorsTab.dark') : t('colorsTab.darkAutomatic')" />
    </span>
    <span class="color-row__name">
      <span v-if="isThemeColorKey(color.key)" class="color-row__theme">{{ t("colorsTab.theme") }}</span>
      <HighlightedText class="color-row__key" :title="color.key" :text="color.key" :highlights="highlights" />
    </span>
    <span class="color-row__value">{{ color.light }}</span>
    <button type="button" class="color-row__edit" :aria-label="t('colorsTab.edit', { key: color.key })" @click="emit('edit')" />
    <span v-if="$slots.actions" class="color-row__actions">
      <slot name="actions" />
    </span>
  </li>
</template>

<style lang="scss" scoped>
// One color: its light and dark swatch, key and light value. A press anywhere on the row edits it; the actions (the
// reorder handle) sit above that button.
.color-row {
  @include flex(row, flex-start, center, var(--space-sm));
  position: relative;
  min-height: var(--control-height);
  padding: var(--space-2xs) var(--space-xs);
  border-bottom: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);

  &:hover {
    background: var(--color-surface-hover);
  }
}

.color-row__swatches {
  @include flex(row, flex-start, center, var(--space-2xs));
}

.color-row__swatch {
  font-size: var(--font-size-lg);
}

.color-row__name {
  @include flex(row, flex-start, center, var(--space-xs));
  flex: 1;
  min-width: 0;
}

.color-row__key {
  @include truncate;
  font-family: var(--font-family-mono);
}

.color-row__theme {
  flex-shrink: 0;
  padding: 0 var(--space-2xs);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.color-row__value {
  color: var(--color-text-muted);
  font-family: var(--font-family-mono);
}

.color-row__edit {
  @include stretched-button;
}

.color-row__actions {
  position: relative;
  z-index: 1;
}
</style>
