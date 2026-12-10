<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditTableDialog from "@/components/dialogs/resources/EditTableDialog.vue";
import TableRow from "@/components/dialogs/resources/TableRow.vue";
import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useHighlight } from "@/composables/use-highlight";
import { fuzzySearch } from "@/model/fuzzy-search";
import { useResourceRenameStore } from "@/stores/resource-rename-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useTableStore } from "@/stores/table-store";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  query: string;
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const tables = useTableStore();
const script = useScriptStore();
const renames = useResourceRenameStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const matches = computed(() =>
  fuzzySearch(
    sheetStore.tables,
    props.query,
    (table) => table.key,
    (table) => table.columns.flatMap((column) => (column.label === "" ? [column.key] : [column.key, column.label])),
  ),
);
const unknownMatches = computed(() => fuzzySearch(script.unknownResources.table, props.query, (entry) => entry.key));
const searching = computed(() => props.query.trim() !== "");

useHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="tables-tab">
    <p v-if="searching && matches.length + unknownMatches.length === 0" class="tables-tab__hint">
      {{ t("tablesTab.noMatches", { query: query.trim() }) }}
    </p>
    <p v-else-if="sheetStore.tables.length === 0" class="tables-tab__hint">{{ t("tablesTab.hint", { example: "${#table.key.column[value]}" }) }}</p>
    <ol v-if="matches.length > 0" class="tables-tab__list">
      <TableRow
        v-for="({ item: table, highlights }, index) in matches"
        :key="table.key"
        :table="table"
        :highlights="highlights"
        :uses="tables.usesOf(table.key)"
        :expanded="isExpanded(table.key)"
        :data-highlight-key="table.key"
        data-reorder-item
        @update:expanded="setExpanded(table.key, $event)"
        @open="tables.edit(table.key)"
      >
        <template v-if="!searching" #actions>
          <ReorderHandle :index="index" :count="sheetStore.tables.length" :label="table.key" @move="tables.move(table.key, $event)" />
        </template>
      </TableRow>
    </ol>
    <AppButton class="tables-tab__add" :icon="IconPlus" @click="tables.startAdding()">{{ t("tablesTab.add") }}</AppButton>
    <UnknownResourceGroup
      :title="t('tablesTab.unknown')"
      :matches="unknownMatches"
      :open-label="(key) => t('tablesTab.addUnknown', { key })"
      @open="tables.startAdding($event)"
      @rename="renames.start('tables', $event)"
    />
    <EditTableDialog />
  </div>
</template>

<style lang="scss" scoped>
// The sheet's tables in their own order with "Add table", then the unknown tables. While a search term is set (it
// matches keys, column keys and column labels), the best matches come first and the tables cannot be reordered.
.tables-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
}

.tables-tab__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.tables-tab__list {
  @include flex(column, flex-start, stretch);
}

.tables-tab__add {
  align-self: flex-start;
}
</style>
