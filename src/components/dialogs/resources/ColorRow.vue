<script lang="ts" setup>
import { useId } from "vue";
import { useI18n } from "vue-i18n";

import ColorPreview from "@/components/dialogs/resources/ColorPreview.vue";
import UsesToggle from "@/components/dialogs/resources/UsesToggle.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import { isThemeColorKey, type SheetColor } from "@/model/sheet-colors";
import type { Span } from "@/script";
import type { Use } from "@/stores/script-store";

defineProps<{
  color: SheetColor;
  highlights: readonly Span[];
  uses: readonly Use[];
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const emit = defineEmits<{
  edit: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
const usesId = useId();
</script>

<template>
  <li class="color-row">
    <span class="color-row__main">
      <ColorPreview class="color-row__preview" :content="color" :title="color.key" />
      <span class="color-row__name">
        <span v-if="isThemeColorKey(color.key)" class="color-row__theme">{{ t("colorsTab.theme") }}</span>
        <HighlightedText class="color-row__key" :title="color.key" :text="color.key" :highlights="highlights" />
      </span>
      <span class="color-row__value">{{ color.light }}</span>
      <button type="button" class="color-row__edit" :aria-label="t('colorsTab.edit', { key: color.key })" @click="emit('edit')" />
      <UsesToggle v-model:expanded="expanded" :name="color.key" :count="uses.length" :controls="usesId" />
      <span v-if="$slots.actions" class="color-row__actions">
        <slot name="actions" />
      </span>
    </span>
    <UsesTree v-if="expanded" :id="usesId" class="color-row__uses" :uses="uses" />
  </li>
</template>

<style lang="scss" scoped>
// One color: its light and dark swatch, key, light value and uses. A press anywhere on the row edits it; the uses
// toggle and the actions (the reorder handle) sit above that button. The uses unfold below the row.
.color-row {
  border-bottom: 1px solid var(--color-border);
}

.color-row__main {
  @include flex(row, flex-start, center, var(--space-sm));
  position: relative;
  min-height: var(--control-height);
  padding: var(--space-2xs) var(--space-xs);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);

  &:hover {
    background: var(--color-surface-hover);
  }
}

.color-row__preview {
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

.color-row__uses {
  contain: inline-size;
  padding: var(--space-xs);
  background: var(--color-background);
}
</style>
