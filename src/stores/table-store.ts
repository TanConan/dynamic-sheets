import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { i18n } from "@/i18n";
import { parseDelimited } from "@/model/csv";
import { moveItem } from "@/model/reorder";
import { newTable, tableKeyProblem, type SheetTable } from "@/model/sheet-tables";
import {
  cellProblemOf,
  cellTextOf,
  changeColumnType,
  columnChanges,
  columnKeyProblem,
  committedCellText,
  draftOf,
  hasProblems,
  importCsv,
  insertColumn,
  insertRow,
  misfitCount,
  pasteCells,
  removeColumn,
  tableOfDraft,
  type CellText,
  type DraftColumn,
  type DraftRow,
  type TableDraft,
} from "@/model/table-draft";
import { isReferenceColumnType, tableColumnTarget, type ColumnType, type TableMatching } from "@/script";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditedResource } from "@/stores/edited-resource";
import { useScriptStore, type Use } from "@/stores/script-store";
import { pickFileWithInput } from "@/persistence/disk-files";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

export interface RemovedColumnUses {
  column: string;
  uses: Use[];
}

export function cellHighlightKey(rowId: string, columnId: string) {
  return `${rowId}:${columnId}`;
}

export const useTableStore = defineStore("table", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const dialogs = useDialogStore();
  const toasts = useToastStore();

  const isEditing = ref(false);
  const editedKey = ref<string | null>(null);
  const draft = ref<TableDraft>(emptyDraft());
  const editedColumnId = ref<string | null>(null);
  const confirmingColumnRemoval = ref(false);
  const isImporting = ref(false);
  const pendingColumnType = ref<ColumnType | null>(null);
  const highlight = ref<readonly string[]>();

  const { confirmingRemoval, isAdding, editedUses, usesOf, commitUpdate, remove, confirmRemove, cancelRemove, move } = useEditedResource({
    subject: "tables",
    referenceTab: "table",
    editedKey,
    isEditing,
    removeFromSheet: sheetStore.removeTable,
    moveInSheet: sheetStore.moveTable,
    close: () => {
      isEditing.value = false;
    },
  });

  const original = computed(() => (editedKey.value === null ? undefined : sheetStore.findTable(editedKey.value)));
  const keyProblem = computed(() => (isEditing.value ? tableKeyProblem(sheetStore.tables, draft.value.key, editedKey.value ?? undefined) : undefined));
  const canSave = computed(() => keyProblem.value === undefined && !hasProblems(draft.value, isKnownResource));
  const editedColumn = computed(() => draft.value.columns.find((column) => column.id === editedColumnId.value));

  const removedColumnUses = computed((): RemovedColumnUses[] => {
    const table = original.value;
    if (table === undefined) {
      return [];
    }
    const firstColumn = table.columns[0]?.key;
    return columnChanges(table, draft.value).removed.flatMap((column) => {
      const uses = [
        ...script.usesOf(tableColumnTarget(table.key, column)),
        ...(column === firstColumn ? script.usesOf(tableColumnTarget(table.key, undefined)) : []),
      ];
      return uses.length === 0 ? [] : [{ column, uses }];
    });
  });

  function isKnownResource(type: ColumnType, key: string) {
    return !isReferenceColumnType(type) || script.hasResource(type, key);
  }

  function newId() {
    return crypto.randomUUID();
  }

  function emptyDraft(): TableDraft {
    return { key: "", matching: "exact", columns: [], rows: [] };
  }

  function open(table: SheetTable, key: string | null, highlighted?: readonly string[]) {
    isEditing.value = true;
    editedKey.value = key;
    draft.value = draftOf(table, newId);
    editedColumnId.value = null;
    confirmingColumnRemoval.value = false;
    isImporting.value = false;
    highlight.value = highlighted;
  }

  function edit(tableKey: string) {
    const table = sheetStore.findTable(tableKey);
    if (table !== undefined) {
      open(table, table.key);
    }
  }

  function startAdding(requestedKey?: string) {
    open(newTable(sheetStore.tables, requestedKey), null);
  }

  function showCells(tableKey: string, columnKey: string, rowIndices: readonly number[]) {
    const table = sheetStore.findTable(tableKey);
    if (table === undefined) {
      return;
    }
    dialogs.open({ kind: "resources", tab: "tables", highlight: [tableKey] });
    open(table, table.key);
    const column = draft.value.columns.find((candidate) => candidate.key === columnKey);
    highlight.value =
      column === undefined ? undefined : rowIndices.flatMap((index) => draft.value.rows[index]?.id ?? []).map((rowId) => cellHighlightKey(rowId, column.id));
  }

  function cancel() {
    isEditing.value = false;
    editedColumnId.value = null;
    isImporting.value = false;
    confirmingRemoval.value = false;
    confirmingColumnRemoval.value = false;
  }

  function save() {
    if (!isEditing.value || !canSave.value) {
      return;
    }
    if (removedColumnUses.value.length > 0) {
      confirmingColumnRemoval.value = true;
      return;
    }
    apply();
  }

  function confirmColumnRemoval() {
    confirmingColumnRemoval.value = false;
    if (isEditing.value && canSave.value) {
      apply();
    }
  }

  function cancelColumnRemoval() {
    confirmingColumnRemoval.value = false;
  }

  function apply() {
    const table = tableOfDraft(draft.value);
    const current = original.value;
    if (current === undefined) {
      sheetStore.addTables([table]);
      commitUpdate(table.key, table.key);
    } else {
      const { names, firstColumn } = columnChanges(current, draft.value);
      sheetStore.updateTable(current.key, table, { names, ...(firstColumn === undefined ? {} : { firstColumn }) });
      commitUpdate(current.key, table.key);
    }
    isEditing.value = false;
  }

  function setKey(key: string) {
    draft.value.key = key;
  }

  function setMatching(matching: TableMatching) {
    draft.value.matching = matching;
  }

  function findRow(rowId: string) {
    return draft.value.rows.find((row) => row.id === rowId);
  }

  function findColumn(columnId: string) {
    return draft.value.columns.find((column) => column.id === columnId);
  }

  function textOf(row: DraftRow, column: DraftColumn): CellText {
    return cellTextOf(row, column);
  }

  function problemOf(row: DraftRow, column: DraftColumn) {
    return cellProblemOf(cellTextOf(row, column), column.type, isKnownResource);
  }

  function setCell(rowId: string, columnId: string, text: CellText) {
    const row = findRow(rowId);
    if (row !== undefined) {
      row.cells[columnId] = text;
    }
  }

  function commitCell(rowId: string, columnId: string) {
    const row = findRow(rowId);
    const column = findColumn(columnId);
    if (row !== undefined && column !== undefined) {
      row.cells[columnId] = committedCellText(cellTextOf(row, column), column.type);
    }
  }

  function clearCell(rowId: string, columnId: string) {
    setCell(rowId, columnId, null);
  }

  function addRow(index = draft.value.rows.length) {
    return insertRow(draft.value, index, newId);
  }

  function removeRow(rowId: string) {
    draft.value.rows = draft.value.rows.filter((row) => row.id !== rowId);
  }

  function moveRow(rowId: string, index: number) {
    const row = findRow(rowId);
    if (row !== undefined) {
      moveItem(draft.value.rows, row, index);
    }
  }

  function addColumn(index: number) {
    const column = insertColumn(draft.value, index, newId);
    editedColumnId.value = column.id;
    return column;
  }

  function deleteColumn(columnId: string) {
    removeColumn(draft.value, columnId);
    if (editedColumnId.value === columnId) {
      editedColumnId.value = null;
    }
  }

  function moveColumn(columnId: string, index: number) {
    const column = findColumn(columnId);
    if (column !== undefined) {
      moveItem(draft.value.columns, column, index);
    }
  }

  function editColumn(columnId: string) {
    editedColumnId.value = columnId;
  }

  function closeColumn() {
    editedColumnId.value = null;
    pendingColumnType.value = null;
  }

  function setColumnKey(key: string) {
    if (editedColumn.value !== undefined) {
      editedColumn.value.key = key;
    }
  }

  function setColumnLabel(label: string) {
    if (editedColumn.value !== undefined) {
      editedColumn.value.label = label;
    }
  }

  function requestColumnType(type: ColumnType) {
    const column = editedColumn.value;
    if (column === undefined || column.type === type) {
      return;
    }
    if (misfitsOf(column, type) > 0) {
      pendingColumnType.value = type;
    } else {
      changeColumnType(draft.value, column, type);
    }
  }

  function confirmColumnType() {
    const column = editedColumn.value;
    const type = pendingColumnType.value;
    pendingColumnType.value = null;
    if (column !== undefined && type !== null) {
      changeColumnType(draft.value, column, type);
    }
  }

  function cancelColumnType() {
    pendingColumnType.value = null;
  }

  function keyProblemOf(column: DraftColumn) {
    return columnKeyProblem(draft.value, column, column.key);
  }

  function misfitsOf(column: DraftColumn, type: ColumnType) {
    return misfitCount(draft.value, column, type, isKnownResource);
  }

  function pasteAt(rowId: string, columnId: string, text: string) {
    const rowIndex = draft.value.rows.findIndex((row) => row.id === rowId);
    const columnIndex = draft.value.columns.findIndex((column) => column.id === columnId);
    const texts = parseDelimited(text.replace(/\r?\n$/, ""), "\t");
    if (rowIndex === -1 || columnIndex === -1 || texts.length === 0) {
      return;
    }
    pasteCells(draft.value, rowIndex, columnIndex, texts, newId);
  }

  function startImport() {
    isImporting.value = true;
  }

  function cancelImport() {
    isImporting.value = false;
  }

  function importText(text: string) {
    if (!importCsv(draft.value, text, newId)) {
      toasts.showError(i18n.global.t("importCsvDialog.empty"));
      return;
    }
    isImporting.value = false;
    editedColumnId.value = null;
  }

  async function importFile() {
    const file = await pickFileWithInput("table");
    if (file !== undefined) {
      importText(await file.text());
    }
  }

  return {
    isEditing,
    editedKey,
    draft,
    isAdding,
    editedUses,
    confirmingRemoval,
    confirmingColumnRemoval,
    removedColumnUses,
    editedColumnId,
    editedColumn,
    isImporting,
    pendingColumnType,
    highlight,
    keyProblem,
    canSave,
    usesOf,
    edit,
    startAdding,
    showCells,
    cancel,
    save,
    confirmColumnRemoval,
    cancelColumnRemoval,
    remove,
    confirmRemove,
    cancelRemove,
    move,
    setKey,
    setMatching,
    textOf,
    problemOf,
    setCell,
    commitCell,
    clearCell,
    addRow,
    removeRow,
    moveRow,
    addColumn,
    deleteColumn,
    moveColumn,
    editColumn,
    closeColumn,
    setColumnKey,
    setColumnLabel,
    requestColumnType,
    confirmColumnType,
    cancelColumnType,
    keyProblemOf,
    misfitsOf,
    pasteAt,
    startImport,
    cancelImport,
    importText,
    importFile,
  };
});
