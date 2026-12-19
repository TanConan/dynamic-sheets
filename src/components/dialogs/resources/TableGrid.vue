<script lang="ts" setup>
import { useElementSize, useEventListener } from "@vueuse/core";
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import { columnTypeIcons } from "@/components/dialogs/resources/column-types";
import TableGridCell from "@/components/dialogs/resources/TableGridCell.vue";
import CompletionList from "@/components/ui/CompletionList.vue";
import ContextMenu from "@/components/ui/ContextMenu.vue";
import MenuGroup from "@/components/ui/MenuGroup.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { focusTextControl } from "@/components/ui/text-control";
import { useContextMenuTrigger, type ContextMenuRequest } from "@/composables/use-context-menu-trigger";
import { useKeyCompletion } from "@/composables/use-key-completion";
import type { DraftColumn, DraftRow } from "@/model/table-draft";
import { isReferenceColumnType } from "@/script";
import { cellHighlightKey, useTableStore } from "@/stores/table-store";
import IconBetweenHorizontalEnd from "~icons/lucide/between-horizontal-end";
import IconBetweenHorizontalStart from "~icons/lucide/between-horizontal-start";
import IconBetweenVerticalEnd from "~icons/lucide/between-vertical-end";
import IconBetweenVerticalStart from "~icons/lucide/between-vertical-start";
import IconEraser from "~icons/lucide/eraser";
import IconPencil from "~icons/lucide/pencil";
import IconTrash from "~icons/lucide/trash";

interface MenuTarget {
  rowId?: string;
  columnId: string;
}

const { t } = useI18n();
const tables = useTableStore();
const root = useTemplateRef("root");
const scroller = useTemplateRef("scroller");
const table = useTemplateRef("table");
const { height: tableHeight } = useElementSize(table);
const contextMenu = useTemplateRef("contextMenu");
const menuTarget = ref<MenuTarget>();
const completingCell = ref<string>();

const columns = computed(() => tables.draft.columns);
const rows = computed(() => tables.draft.rows);
const menuRow = computed(() => rows.value.find((row) => row.id === menuTarget.value?.rowId));
const menuColumn = computed(() => columns.value.find((column) => column.id === menuTarget.value?.columnId));

const completion = useKeyCompletion((input, key) => {
  const { rowId, columnId } = input.closest<HTMLElement>("[data-row-id]")?.dataset ?? {};
  if (rowId !== undefined && columnId !== undefined) {
    tables.setCell(rowId, columnId, key);
  }
});

function columnName(column: DraftColumn) {
  return column.label === "" ? column.key : column.label;
}

function cellLabel(column: DraftColumn, rowIndex: number) {
  return t("editTableDialog.cell", { column: columnName(column), row: rowIndex + 1 });
}

function previewOf(row: DraftRow, column: DraftColumn) {
  return isReferenceColumnType(column.type) ? completion.previewOf(column.type, tables.textOf(row, column)) : undefined;
}

function completionOf(row: DraftRow, column: DraftColumn) {
  if (!isReferenceColumnType(column.type)) {
    return undefined;
  }
  const expanded = completion.anchor.value !== undefined && completion.items.value.length > 0 && completingCell.value === cellHighlightKey(row.id, column.id);
  const activeId = expanded ? completion.activeId.value : undefined;
  return { listId: completion.listId, expanded, ...(activeId === undefined ? {} : { activeId }) };
}

function cellElement(rowId: string, columnId: string) {
  return scroller.value?.querySelector<HTMLElement>(`[data-row-id="${rowId}"][data-column-id="${columnId}"]`) ?? undefined;
}

function cellPlace(target: EventTarget | null) {
  const cell = target instanceof Element ? target.closest<HTMLElement>("[data-row-id]") : null;
  const rowIndex = rows.value.findIndex((row) => row.id === cell?.dataset.rowId);
  const columnIndex = columns.value.findIndex((column) => column.id === cell?.dataset.columnId);
  return rowIndex === -1 || columnIndex === -1 ? undefined : { rowIndex, columnIndex };
}

async function focusCell(rowIndex: number, columnIndex: number) {
  await nextTick();
  const row = rows.value[rowIndex];
  const column = columns.value[columnIndex];
  const control =
    row === undefined || column === undefined ? undefined : (cellElement(row.id, column.id)?.querySelector<HTMLInputElement>("[data-cell]") ?? undefined);
  if (control !== undefined) {
    focusTextControl(control, control.type === "checkbox" ? undefined : "all");
  }
}

function moveFocus(event: KeyboardEvent, rowIndex: number, columnIndex: number) {
  if (rowIndex < 0 || columnIndex < 0 || columnIndex >= columns.value.length) {
    return;
  }
  event.preventDefault();
  if (event.target instanceof HTMLInputElement && event.target.type !== "checkbox") {
    event.target.dispatchEvent(new Event("change"));
  }
  if (rowIndex >= rows.value.length) {
    tables.addRow();
  }
  void focusCell(rowIndex, columnIndex);
}

function handleKeydown(event: KeyboardEvent) {
  if (completion.handleKeydown(event)) {
    return;
  }
  if (event.ctrlKey && event.code === "Space") {
    event.preventDefault();
    openCompletion(event.target);
    return;
  }
  const place = cellPlace(event.target);
  if (place === undefined || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  if (!(event.target instanceof HTMLInputElement) && event.key !== "Tab") {
    return;
  }
  const { rowIndex, columnIndex } = place;
  const lastColumn = columns.value.length - 1;
  switch (event.key) {
    case "Tab": {
      const next = event.shiftKey ? columnIndex - 1 : columnIndex + 1;
      if (next >= 0 && next <= lastColumn) {
        moveFocus(event, rowIndex, next);
      } else if (event.shiftKey ? rowIndex > 0 : rowIndex < rows.value.length - 1) {
        moveFocus(event, rowIndex + (event.shiftKey ? -1 : 1), event.shiftKey ? lastColumn : 0);
      }
      break;
    }
    case "Enter":
      moveFocus(event, rowIndex + (event.shiftKey ? -1 : 1), columnIndex);
      break;
    case "ArrowDown":
      if (!event.shiftKey && rowIndex < rows.value.length - 1) {
        moveFocus(event, rowIndex + 1, columnIndex);
      }
      break;
    case "ArrowUp":
      if (!event.shiftKey) {
        moveFocus(event, rowIndex - 1, columnIndex);
      }
      break;
  }
}

function handleInput(event: Event) {
  openCompletion(event.target);
}

function openCompletion(input: EventTarget | null) {
  const place = cellPlace(input);
  const row = rows.value[place?.rowIndex ?? -1];
  const column = columns.value[place?.columnIndex ?? -1];
  if (input instanceof HTMLInputElement && row !== undefined && column !== undefined && isReferenceColumnType(column.type)) {
    completingCell.value = cellHighlightKey(row.id, column.id);
    void completion.update(input, column.type);
  }
}

function handleFocusout(event: FocusEvent) {
  if (completion.isOpenFor(event.target)) {
    completion.close();
  }
}

function handlePaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData("text/plain") ?? "";
  const cell = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-row-id]") : null;
  const { rowId, columnId } = cell?.dataset ?? {};
  if (rowId === undefined || columnId === undefined || !(event.target instanceof HTMLInputElement) || !/[\t\n]/.test(text.trim())) {
    return;
  }
  event.preventDefault();
  tables.pasteAt(rowId, columnId, text);
}

function openMenu(request: ContextMenuRequest) {
  const element = request.target instanceof Element ? request.target.closest<HTMLElement>("[data-column-id]") : null;
  const columnId = element?.dataset.columnId;
  if (columnId === undefined) {
    return;
  }
  completion.close();
  const rowId = element?.dataset.rowId;
  menuTarget.value = { columnId, ...(rowId === undefined ? {} : { rowId }) };
  void contextMenu.value?.openAt(request);
}

function insertRow(offset: number) {
  const index = rows.value.findIndex((row) => row.id === menuRow.value?.id);
  if (index !== -1) {
    tables.addRow(index + offset);
  }
}

function insertColumn(offset: number) {
  const index = columns.value.findIndex((column) => column.id === menuColumn.value?.id);
  if (index !== -1) {
    tables.addColumn(index + offset);
  }
}

useContextMenuTrigger(scroller, openMenu, () => contextMenu.value?.isOpen ?? false);
defineExpose({ focusCell });
useEventListener(scroller, "scroll", () => completion.close(), { passive: true });
</script>

<template>
  <div ref="root" class="table-grid">
    <div ref="scroller" class="table-grid__scroller" @keydown="handleKeydown" @input="handleInput" @focusout="handleFocusout" @paste="handlePaste">
      <table ref="table" class="table-grid__table" :style="{ '--table-grid-height': `${tableHeight}px` }">
        <thead>
          <tr>
            <th
              v-for="(column, columnIndex) in columns"
              :key="column.id"
              scope="col"
              class="table-grid__header"
              :class="{ 'table-grid__header--first': columnIndex === 0, 'table-grid__header--invalid': tables.keyProblemOf(column) }"
              :data-reorder-item="column.id"
              :data-column-id="column.id"
              :data-highlight-key="column.id"
            >
              <span class="table-grid__heading">
                <button
                  type="button"
                  class="table-grid__column"
                  :title="column.key"
                  :aria-label="t('editTableDialog.editColumn', { column: columnName(column), type: t(`editColumnDialog.types.${column.type}`) })"
                  @click="tables.editColumn(column.id)"
                >
                  <component :is="columnTypeIcons[column.type]" class="table-grid__type" aria-hidden="true" />
                  <span class="table-grid__name">{{ columnName(column) }}</span>
                </button>
                <ReorderHandle
                  orientation="horizontal"
                  :index="columnIndex"
                  :count="columns.length"
                  :label="columnName(column)"
                  @move="tables.moveColumn(column.id, $event)"
                />
              </span>
            </th>
            <td class="table-grid__end" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, rowIndex) in rows" :key="row.id" class="table-grid__row" data-reorder-item>
            <TableGridCell
              v-for="(column, columnIndex) in columns"
              :key="column.id"
              :class="{ 'table-grid__first': columnIndex === 0 }"
              :row="row"
              :column="column"
              :label="cellLabel(column, rowIndex)"
              :preview="previewOf(row, column)"
              :completion="completionOf(row, column)"
              :data-row-id="row.id"
              :data-column-id="column.id"
              :data-reorder-follows="column.id"
              :data-highlight-key="cellHighlightKey(row.id, column.id)"
            />
            <td class="table-grid__end">
              <ReorderHandle
                :index="rowIndex"
                :count="rows.length"
                :label="t('editTableDialog.row', { row: rowIndex + 1 })"
                @move="tables.moveRow(row.id, $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <CompletionList
      :id="completion.listId"
      :items="completion.items.value"
      :active-index="completion.activeIndex.value"
      :anchor="completion.anchor.value"
      :label="t('editTableDialog.keys')"
      @select="completion.select"
    />
    <ContextMenu ref="contextMenu">
      <MenuGroup v-if="menuRow && menuColumn" :label="t('editTableDialog.menu.value')">
        <MenuItem :icon="IconEraser" :disabled="tables.textOf(menuRow, menuColumn) === null" @select="tables.clearCell(menuRow.id, menuColumn.id)">
          {{ t("editTableDialog.menu.deleteValue") }}
        </MenuItem>
      </MenuGroup>
      <MenuGroup v-if="menuRow" :label="t('editTableDialog.menu.row')">
        <MenuItem :icon="IconBetweenHorizontalStart" @select="insertRow(0)">{{ t("editTableDialog.menu.insertRowAbove") }}</MenuItem>
        <MenuItem :icon="IconBetweenHorizontalEnd" @select="insertRow(1)">{{ t("editTableDialog.menu.insertRowBelow") }}</MenuItem>
        <MenuItem :icon="IconTrash" danger @select="tables.removeRow(menuRow.id)">{{ t("editTableDialog.menu.removeRow") }}</MenuItem>
      </MenuGroup>
      <MenuGroup v-if="menuColumn" :label="t('editTableDialog.menu.column')">
        <MenuItem :icon="IconPencil" @select="tables.editColumn(menuColumn.id)">{{ t("editTableDialog.menu.editColumn") }}</MenuItem>
        <MenuItem :icon="IconBetweenVerticalStart" @select="insertColumn(0)">{{ t("editTableDialog.menu.insertColumnLeft") }}</MenuItem>
        <MenuItem :icon="IconBetweenVerticalEnd" @select="insertColumn(1)">{{ t("editTableDialog.menu.insertColumnRight") }}</MenuItem>
        <MenuItem :icon="IconTrash" danger :disabled="columns.length <= 1" @select="tables.deleteColumn(menuColumn.id)">
          {{ t("editTableDialog.menu.removeColumn") }}
        </MenuItem>
      </MenuGroup>
    </ContextMenu>
  </div>
</template>

<style lang="scss" scoped>
// The grid of a table: a header row with the columns (a press edits a column, the handles move it), one row per table
// row with its handle at the end (rows are removed from the context menu). The grid is as high as the table and
// scrolls sideways on its own; the first column (the key column) and the row handles stay in view. The completion list
// lives outside the scrolling part, so it is never clipped.
.table-grid {
  @include flex(column);
  position: relative;
  min-width: 0;
}

// As wide as the table, or as the grid when the table is wider – so its frame always ends at the table.
.table-grid__scroller {
  align-self: flex-start;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

// The grid draws its lines: every cell the line below and after it, except where the frame of the scroller already
// draws one (the last row, the end column). The end column draws the line before it instead of the last column, so a
// line stays between it and the cells scrolling below it.
// The sticky cells (first column, end column) need no z-index: being positioned already paints them above the cells
// scrolling below them, and a dragged row or column (lifted by the reorder styles) passes over them.
.table-grid__table {
  border-collapse: separate;
  border-spacing: 0;

  > * > tr > * {
    border-block-end: 1px solid var(--color-border);
    border-inline-end: 1px solid var(--color-border);

    &:nth-last-child(2),
    &:last-child {
      border-inline-end: none;
    }
  }

  > tbody > tr:last-child > * {
    border-block-end: none;
  }

  // While a row or column is dragged, the lines the cells do not draw themselves are added as inset shadows, which
  // take no space: around the dragged one while it moves between places, the line before the one after the gap
  // (`data-reorder-gap="start"`) and the outer line of the last one when it leaves the end (`end`). A dragged one that
  // exactly fills its place (`data-reorder-in-place`) needs no extra line, and the one lying at the end against the
  // frame (`data-reorder-last`) drops its own line after it, keeping its size.
  > * > tr > * {
    box-shadow:
      var(--table-grid-row-start, 0 0 transparent), var(--table-grid-row-end, 0 0 transparent), var(--table-grid-column-start, 0 0 transparent),
      var(--table-grid-column-end, 0 0 transparent);
  }

  > tbody > tr {
    &[data-reorder="dragging"]:not([data-reorder-in-place]),
    &[data-reorder-gap="start"] {
      --table-grid-row-start: inset 0 1px var(--color-border);
    }

    &:last-child:is([data-reorder="dragging"], [data-reorder-gap="end"]):not([data-reorder-last]) {
      --table-grid-row-end: inset 0 -1px var(--color-border);
    }

    &[data-reorder-last] > * {
      border-block-end-color: transparent;
    }
  }

  > * > tr > [data-reorder] {
    &[data-reorder="dragging"]:not([data-reorder-in-place]),
    &[data-reorder-gap="start"] {
      --table-grid-column-start: inset 1px 0 var(--color-border);
    }

    &:nth-last-child(2):is([data-reorder="dragging"], [data-reorder-gap="end"]):not([data-reorder-last]) {
      --table-grid-column-end: inset -1px 0 var(--color-border);
    }

    &[data-reorder-last] {
      border-inline-end-color: transparent;
    }
  }

  // A dragged column is lifted with one shadow around the whole column (a shadow per cell would show between them):
  // the dragged header carries a box as high as the table (`--table-grid-height`), behind the cells of the column.
  > thead > tr > [data-reorder="dragging"]::after {
    content: "";
    position: absolute;
    inset: 0 0 auto;
    z-index: -1;
    height: var(--table-grid-height);
    box-shadow: var(--shadow-lg);
    pointer-events: none;
  }
}

thead > tr > * {
  background: var(--color-background);
}

.table-grid__end {
  position: sticky;
  right: 0;
  padding: 0 var(--space-2xs);
  border-inline-start: 1px solid var(--color-border);
  background: var(--reorder-fill, var(--color-surface));

  thead & {
    background: var(--color-background);
  }
}

.table-grid__header {
  padding: 0;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  text-align: start;
  white-space: nowrap;

  &--first {
    position: sticky;
    left: 0;

    &[data-reorder] {
      position: relative;
    }
  }

  &--invalid {
    color: var(--color-danger);
  }
}

// The first column stays in view while the grid scrolls sideways – except while a column is dragged: then it moves like
// every other column, in its real place (the drag measures it there), and after the drop the new first column sticks.
.table-grid__first {
  position: sticky;
  left: 0;

  &[data-reorder] {
    position: relative;
  }
}

.table-grid__heading {
  @include flex(row, space-between, center, var(--space-2xs));
  padding-inline-end: var(--space-2xs);
}

.table-grid__column {
  @include flex(row, flex-start, center, var(--space-xs));
  flex: 1 1 auto;
  min-width: 0;
  padding: var(--space-xs);
  border: none;
  border-radius: var(--radius-sm);
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: var(--color-surface-hover);
  }

  &:focus-visible {
    @include focus-ring(-2px);
  }
}

.table-grid__type {
  @include icon-size(var(--icon-size-sm));
  color: var(--color-text-muted);
}

.table-grid__name {
  @include truncate;
}
</style>
