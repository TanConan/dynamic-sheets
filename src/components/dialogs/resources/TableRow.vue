<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import type { SheetTable } from "@/model/sheet-tables";
import type { Span } from "@/script";
import type { Use } from "@/stores/script-store";
import IconTable from "~icons/lucide/table";

defineProps<{
  table: SheetTable;
  highlights: readonly Span[];
  uses: readonly Use[];
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const emit = defineEmits<{
  open: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
</script>

<template>
  <ResourceRow v-model:expanded="expanded" :name="table.key" :uses="uses" :open-label="t('tablesTab.edit', { key: table.key })" @open="emit('open')">
    <IconTable class="table-row__icon" aria-hidden="true" />
    <span class="table-row__name">
      <HighlightedText class="table-row__key" :title="table.key" :text="table.key" :highlights="highlights" />
      <span class="table-row__details">
        {{ t("tablesTab.columns", table.columns.length) }} · {{ t("tablesTab.rows", table.rows.length) }} ·
        {{ t(`tablesTab.matchings.${table.matching}`) }}
      </span>
    </span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One table: its key, size and matching. A press anywhere on the row opens it.
.table-row__icon {
  @include icon-size(var(--icon-size-md));
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.table-row__name {
  @include flex(row, flex-start, baseline, var(--space-sm));
  flex: 1;
  min-width: 0;
}

.table-row__key {
  @include truncate;
  flex-shrink: 0;
  max-width: 100%;
  font-family: var(--font-family-mono);
}

.table-row__details {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
