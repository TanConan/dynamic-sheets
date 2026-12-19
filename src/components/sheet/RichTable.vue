<script lang="ts" setup>
import { computed } from "vue";

import RichTableCell from "@/components/sheet/RichTableCell.vue";
import SheetColorSwatch from "@/components/sheet/SheetColorSwatch.vue";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import SheetImage from "@/components/sheet/SheetImage.vue";
import SheetCheckbox from "@/components/ui/SheetCheckbox.vue";
import { formatNumber, isReferenceColumnType, type ReferenceColumnType, type TableCell } from "@/script";
import type { TableColumn } from "@/model/sheet-tables";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  tableKey: string;
  design?: boolean;
}>();

const script = useScriptStore();

type ShownCell =
  | { kind: "empty" }
  | { kind: "text"; text: string }
  | { kind: "template"; source: string }
  | { kind: "boolean"; checked: boolean }
  | { kind: "reference"; type: ReferenceColumnType; key: string };

const table = computed(() => script.tableOf(props.tableKey));
const renderedCells = computed(() => script.tableCellsOf(props.tableKey));
const rows = computed(() => table.value?.rows.map((row) => table.value?.columns.map((column, index) => shownCell(column, row[index] ?? null)) ?? []) ?? []);

function shownCell({ type }: TableColumn, cell: TableCell): ShownCell {
  if (cell === null) {
    return { kind: "empty" };
  }
  if (typeof cell === "number") {
    return { kind: "text", text: formatNumber(cell) };
  }
  if (typeof cell === "boolean") {
    return { kind: "boolean", checked: cell };
  }
  if (type === "template") {
    return { kind: "template", source: cell };
  }
  return isReferenceColumnType(type) ? { kind: "reference", type, key: cell } : { kind: "text", text: cell };
}

function columnName(index: number) {
  const column = table.value?.columns[index];
  return column === undefined ? "" : column.label || column.key;
}
</script>

<template>
  <table v-if="table" class="rich-table">
    <thead>
      <tr>
        <th v-for="(column, index) in table.columns" :key="column.key" class="rich-table__cell" :class="`rich-table__cell--${column.type}`" scope="col">
          {{ columnName(index) }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(row, rowIndex) in rows" :key="rowIndex">
        <td v-for="(cell, columnIndex) in row" :key="columnIndex" class="rich-table__cell" :class="`rich-table__cell--${table.columns[columnIndex]?.type}`">
          <RichTableCell
            v-if="cell.kind === 'template'"
            :place="{ table: tableKey, row: rowIndex, column: columnIndex }"
            :parts="renderedCells[rowIndex]?.[columnIndex] ?? []"
            :source="cell.source"
            :design="design"
          />
          <template v-else-if="cell.kind === 'text'">{{ cell.text }}</template>
          <SheetCheckbox v-else-if="cell.kind === 'boolean'" :checked="cell.checked" :aria-label="columnName(columnIndex)" disabled />
          <SheetColorSwatch v-else-if="cell.kind === 'reference' && cell.type === 'color'" :color-key="cell.key" />
          <SheetIcon v-else-if="cell.kind === 'reference' && cell.type === 'icon'" :icon-key="cell.key" />
          <SheetImage v-else-if="cell.kind === 'reference'" :image-key="cell.key" />
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style lang="scss" scoped>
// A table in rich text: a grid of thin lines in the border color around every cell and around the table. The lines are
// inset shadows – each cell draws its top and start line, the table its bottom and end line – so they never add height
// and every row stays a whole number of text lines.
.rich-table {
  --rich-table-line: 0.5pt;
  --rich-table-line-color: var(--sheet-color-border);

  max-width: 100%;
  border-collapse: collapse;
  box-shadow: inset calc(-1 * var(--rich-table-line)) calc(-1 * var(--rich-table-line)) 0 0 var(--rich-table-line-color);
}

.rich-table__cell {
  padding: 0 0.3em;
  box-shadow: inset var(--rich-table-line) var(--rich-table-line) 0 0 var(--rich-table-line-color);
  text-align: start;
  vertical-align: top;
  overflow-wrap: break-word;
  white-space: pre-wrap;
}

th.rich-table__cell {
  font-weight: bold;
}

.rich-table__cell--number {
  font-variant-numeric: tabular-nums;
  text-align: end;
}
</style>
