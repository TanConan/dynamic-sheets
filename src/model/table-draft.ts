import { keyProblem, type KeyProblem } from "@/model/names";
import {
  cellText,
  defaultCell,
  detectColumnType,
  importedCell,
  isEmptyCellText,
  newColumnKey,
  parseCell,
  tableFromCsv,
  type CellProblem,
  type SheetTable,
  type TableColumn,
} from "@/model/sheet-tables";
import type { ColumnType, TableCell, TableMatching } from "@/script/tables";

export type CellText = string | null;

export interface DraftColumn extends TableColumn {
  id: string;
  original?: string;
}

export interface DraftRow {
  id: string;
  cells: Record<string, CellText>;
}

export interface TableDraft {
  key: string;
  matching: TableMatching;
  columns: DraftColumn[];
  rows: DraftRow[];
}

export interface ColumnChanges {
  names: Map<string, string>;
  removed: string[];
  firstColumn?: string;
}

export type IsKnownResource = (type: ColumnType, key: string) => boolean;

export type NewId = () => string;

export const NEW_COLUMN_TYPE: ColumnType = "text";

export function draftOf(table: SheetTable, newId: NewId): TableDraft {
  const columns = table.columns.map((column): DraftColumn => ({ ...column, id: newId(), original: column.key }));
  return {
    key: table.key,
    matching: table.matching,
    columns,
    rows: table.rows.map((row) => draftRow(columns, (index) => cellText(row[index] ?? null), newId)),
  };
}

export function draftRow(columns: readonly DraftColumn[], textAt: (index: number) => CellText, newId: NewId): DraftRow {
  return { id: newId(), cells: Object.fromEntries(columns.map((column, index) => [column.id, textAt(index)])) };
}

export function defaultCellText(type: ColumnType): CellText {
  return cellText(defaultCell(type));
}

export function newDraftRow(columns: readonly DraftColumn[], newId: NewId): DraftRow {
  return draftRow(columns, (index) => defaultCellText(columns[index]?.type ?? NEW_COLUMN_TYPE), newId);
}

export function insertRow(draft: TableDraft, index: number, newId: NewId): DraftRow {
  const row = newDraftRow(draft.columns, newId);
  draft.rows.splice(clampIndex(index, draft.rows.length), 0, row);
  return row;
}

export function insertColumn(draft: TableDraft, index: number, newId: NewId, type: ColumnType = NEW_COLUMN_TYPE): DraftColumn {
  const column: DraftColumn = {
    id: newId(),
    key: newColumnKey(draft.columns.map((candidate) => candidate.key)),
    label: "",
    type,
  };
  draft.columns.splice(clampIndex(index, draft.columns.length), 0, column);
  for (const row of draft.rows) {
    row.cells[column.id] = defaultCellText(column.type);
  }
  return column;
}

export function removeColumn(draft: TableDraft, columnId: string) {
  draft.columns = draft.columns.filter((column) => column.id !== columnId);
  for (const row of draft.rows) {
    delete row.cells[columnId];
  }
}

export function cellTextOf(row: DraftRow, column: DraftColumn): CellText {
  return row.cells[column.id] ?? null;
}

export function committedCellText(text: CellText, type: ColumnType): CellText {
  if (text === null) {
    return null;
  }
  switch (type) {
    case "number":
      return text.trim() === "" ? defaultCellText(type) : text.trim();
    case "text":
    case "boolean":
      return text;
    default:
      return text.trim() === "" ? null : text.trim();
  }
}

export function cellProblemOf(text: CellText, type: ColumnType, isKnown: IsKnownResource): CellProblem | undefined {
  const parsed = parseCell(text, type, (key) => isKnown(type, key));
  return parsed.ok ? undefined : parsed.problem;
}

function blocksSave(text: CellText, type: ColumnType) {
  return cellProblemOf(text, type, () => true) !== undefined;
}

export function convertedCellText(text: CellText, type: ColumnType): CellText {
  return text === "" && type !== "text" ? null : text;
}

export function misfitCount(draft: TableDraft, column: DraftColumn, type: ColumnType) {
  return draft.rows.filter((row) => blocksSave(convertedCellText(cellTextOf(row, column), type), type)).length;
}

export function changeColumnType(draft: TableDraft, column: DraftColumn, type: ColumnType) {
  column.type = type;
  for (const row of draft.rows) {
    row.cells[column.id] = convertedCellText(cellTextOf(row, column), type);
  }
}

export function columnKeyProblem(draft: TableDraft, column: DraftColumn, key: string): KeyProblem | undefined {
  return keyProblem(key, undefined, (taken) => draft.columns.some((candidate) => candidate !== column && candidate.key === taken));
}

export function hasProblems(draft: TableDraft) {
  return (
    draft.columns.some((column) => columnKeyProblem(draft, column, column.key) !== undefined) ||
    draft.rows.some((row) => draft.columns.some((column) => blocksSave(cellTextOf(row, column), column.type)))
  );
}

export function tableOfDraft(draft: TableDraft): SheetTable {
  return {
    key: draft.key,
    matching: draft.matching,
    columns: draft.columns.map(({ key, label, type }) => ({ key, label, type })),
    rows: draft.rows.map((row) => draft.columns.map((column) => parsedCell(cellTextOf(row, column), column.type))),
  };
}

function parsedCell(text: CellText, type: ColumnType): TableCell {
  const parsed = parseCell(text, type);
  return parsed.ok ? parsed.cell : null;
}

export function columnChanges(original: SheetTable, draft: TableDraft): ColumnChanges {
  const kept = new Set(draft.columns.flatMap((column) => (column.original === undefined ? [] : [column.original])));
  const names = new Map(
    draft.columns.flatMap((column) => (column.original === undefined || column.original === column.key ? [] : [[column.original, column.key] as const])),
  );
  const oldFirst = original.columns[0]?.key;
  const firstMoved = oldFirst !== undefined && draft.columns[0]?.original !== oldFirst;
  return {
    names,
    removed: original.columns.map((column) => column.key).filter((key) => !kept.has(key)),
    ...(firstMoved ? { firstColumn: names.get(oldFirst) ?? oldFirst } : {}),
  };
}

export function pasteCells(draft: TableDraft, rowIndex: number, columnIndex: number, texts: readonly (readonly string[])[], newId: NewId) {
  const width = Math.max(0, ...texts.map((row) => row.length));
  while (draft.columns.length < columnIndex + width) {
    const offset = draft.columns.length - columnIndex;
    insertColumn(draft, draft.columns.length, newId, detectColumnType(texts.map((row) => row[offset] ?? "")));
  }
  while (draft.rows.length < rowIndex + texts.length) {
    insertRow(draft, draft.rows.length, newId);
  }
  texts.forEach((pastedRow, rowOffset) => {
    const row = draft.rows[rowIndex + rowOffset];
    pastedRow.forEach((text, columnOffset) => {
      const column = draft.columns[columnIndex + columnOffset];
      if (row !== undefined && column !== undefined) {
        row.cells[column.id] = isEmptyCellText(text) ? null : (cellText(importedCell(text, column.type)) ?? text.trim());
      }
    });
  });
}

export function importCsv(draft: TableDraft, text: string, newId: NewId): boolean {
  const imported = tableFromCsv(text);
  if (imported === undefined) {
    return false;
  }
  replaceGrid(draft, imported.columns, imported.rows, newId);
  return true;
}

function replaceGrid(draft: TableDraft, columns: readonly TableColumn[], rows: readonly (readonly TableCell[])[], newId: NewId) {
  const previous = new Map(draft.columns.flatMap((column) => (column.original === undefined ? [] : [[column.key, column.original] as const])));
  draft.columns = columns.map((column): DraftColumn => {
    const original = previous.get(column.key);
    return { ...column, id: newId(), ...(original === undefined ? {} : { original }) };
  });
  draft.rows = rows.map((row) => draftRow(draft.columns, (index) => cellText(row[index] ?? null), newId));
}

function clampIndex(index: number, length: number) {
  return Math.max(0, Math.min(index, length));
}
