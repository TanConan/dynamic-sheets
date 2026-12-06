<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ColorPreview from "@/components/dialogs/resources/ColorPreview.vue";
import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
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
</script>

<template>
  <ResourceRow v-model:expanded="expanded" :name="color.key" :uses="uses" :open-label="t('colorsTab.edit', { key: color.key })" @open="emit('edit')">
    <ColorPreview class="color-row__preview" :content="color" :title="color.key" />
    <span class="color-row__name">
      <span v-if="isThemeColorKey(color.key)" class="color-row__theme">{{ t("colorsTab.theme") }}</span>
      <HighlightedText class="color-row__key" :title="color.key" :text="color.key" :highlights="highlights" />
    </span>
    <span class="color-row__value">{{ color.light }}</span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One color: its light and dark swatch, key and light value. A press anywhere on the row edits it.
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
</style>
