<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { tableContentSchema } from "@/model/sheet-tables";
import IconTable from "~icons/lucide/table";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const { t } = useI18n();

const size = computed(() => {
  const table = tableContentSchema.safeParse(props.content).data;
  return table === undefined ? undefined : { columns: table.columns.length, rows: table.rows.length };
});
</script>

<template>
  <span v-if="size" class="table-preview" :title="title">
    <IconTable class="table-preview__icon" aria-hidden="true" />
    <span>{{ t("tablesTab.size", size) }}</span>
  </span>
</template>

<style lang="scss" scoped>
// The size of a table's content (columns × rows), where other resources show their swatch or silhouette.
.table-preview {
  @include flex(row, flex-start, center, var(--space-2xs));
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.table-preview__icon {
  @include icon-size(var(--icon-size-sm));
}
</style>
