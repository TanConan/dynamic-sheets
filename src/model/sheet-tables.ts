import { z } from "zod";

import { parseCsv } from "@/model/csv";
import { copyName, keyFromName, keyProblem, type KeyProblem } from "@/model/names";
import { isValidIdentifier } from "@/script/identifiers";
import { COLUMN_TYPES, isReferenceColumnType, TABLE_MATCHINGS, type ColumnType, type TableCell } from "@/script/tables";

export const NEW_TABLE_KEY = "table";
export const NEW_COLUMN_KEY = "column";
const NEW_TABLE_ROWS = 3;

export const tableColumnSchema = z.object({
  key: z.string().refine(isValidIdentifier),
  label: z.string().default(""),
  type: z.enum(COLUMN_TYPES),
});

export const tableCellSchema = z.union([z.number(), z.string(), z.boolean(), z.null()]);

const tableShape = {
  matching: z.enum(TABLE_MATCHINGS),
  columns: z.array(tableColumnSchema),
  rows: z.array(z.array(tableCellSchema)),
};

type TableShape = z.infer<z.ZodObject<typeof tableShape>>;

function validateTable(table: TableShape, context: z.RefinementCtx) {
  for (const key of duplicateKeys(table.columns.map((column) => column.key))) {
    context.addIssue({ code: "custom", message: `Duplicate column "${key}"`, path: ["columns"] });
  }
  table.rows.forEach((row, rowIndex) => {
    if (row.length !== table.columns.length) {
      context.addIssue({ code: "custom", message: `Row ${rowIndex + 1} has ${row.length} cells`, path: ["rows", rowIndex] });
    }
    row.forEach((cell, columnIndex) => {
      const column = table.columns[columnIndex];
      if (column !== undefined && !cellFits(column.type, cell)) {
        context.addIssue({ code: "custom", message: `Cell does not fit ${column.type}`, path: ["rows", rowIndex, columnIndex] });
      }
    });
  });
}

export const tableContentSchema = z.object(tableShape).superRefine(validateTable);

export const sheetTableSchema = z
  .object({ key: z.string().refine(isValidIdentifier), ...tableShape })
  .superRefine((table, context) => validateTable(table, context));

export type TableColumn = z.infer<typeof tableColumnSchema>;
export type TableContent = z.infer<typeof tableContentSchema>;
export type SheetTable = z.infer<typeof sheetTableSchema>;

export type CellProblem = "notANumber" | "notABoolean" | "invalidKey" | "unknownResource";

export type ParsedCell = { ok: true; cell: TableCell } | { ok: false; problem: CellProblem };

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const DECIMAL_COMMA_NUMBER = /^[+-]?\d+,\d+$/;
const DASH = /^[-–—]$/;
const TRUE_TEXTS = new Set(["true", "yes"]);
const FALSE_TEXTS = new Set(["false", "no"]);

export function cellFits(type: ColumnType, cell: TableCell): boolean {
  if (cell === null) {
    return true;
  }
  switch (type) {
    case "number":
      return typeof cell === "number" && Number.isFinite(cell);
    case "text":
      return typeof cell === "string";
    case "boolean":
      return typeof cell === "boolean";
    default:
      return typeof cell === "string" && isValidIdentifier(cell);
  }
}

export function defaultCell(type: ColumnType): TableCell {
  switch (type) {
    case "number":
      return 0;
    case "text":
      return "";
    case "boolean":
      return false;
    default:
      return null;
  }
}

export function cellText(cell: TableCell): string | null {
  return cell === null ? null : String(cell);
}

export function parseNumber(text: string, decimalComma = false): number | undefined {
  const trimmed = text.trim();
  if (NUMBER.test(trimmed)) {
    return Number(trimmed);
  }
  return decimalComma && DECIMAL_COMMA_NUMBER.test(trimmed) ? Number(trimmed.replace(",", ".")) : undefined;
}

export function parseBoolean(text: string): boolean | undefined {
  const lower = text.trim().toLowerCase();
  return TRUE_TEXTS.has(lower) ? true : FALSE_TEXTS.has(lower) ? false : undefined;
}

export function parseCell(text: string | null, type: ColumnType, isKnown: (key: string) => boolean = () => true, decimalComma = false): ParsedCell {
  if (text === null) {
    return { ok: true, cell: null };
  }
  switch (type) {
    case "number": {
      const number = parseNumber(text, decimalComma);
      return number === undefined ? { ok: false, problem: "notANumber" } : { ok: true, cell: number };
    }
    case "text":
      return { ok: true, cell: text };
    case "boolean": {
      const boolean = parseBoolean(text);
      return boolean === undefined ? { ok: false, problem: "notABoolean" } : { ok: true, cell: boolean };
    }
    default: {
      const key = text.trim();
      if (!isValidIdentifier(key)) {
        return { ok: false, problem: "invalidKey" };
      }
      return isKnown(key) ? { ok: true, cell: key } : { ok: false, problem: "unknownResource" };
    }
  }
}

export function isEmptyCellText(text: string) {
  const trimmed = text.trim();
  return trimmed === "" || DASH.test(trimmed);
}

export function detectColumnType(texts: readonly string[], decimalComma = false): ColumnType {
  const filled = texts.filter((text) => !isEmptyCellText(text));
  if (filled.length > 0 && filled.every((text) => parseNumber(text, decimalComma) !== undefined)) {
    return "number";
  }
  return filled.length > 0 && filled.every((text) => parseBoolean(text) !== undefined) ? "boolean" : "text";
}

export function importedCell(text: string, type: ColumnType, decimalComma = false): TableCell {
  if (isEmptyCellText(text)) {
    return null;
  }
  const parsed = parseCell(text, type, () => true, decimalComma);
  return parsed.ok ? parsed.cell : null;
}

export function tableKeyProblem(tables: readonly SheetTable[], key: string, currentKey?: string): KeyProblem | undefined {
  return keyProblem(key, currentKey, (taken) => tables.some((table) => table.key === taken));
}

export function columnKeyFromLabel(label: string, index: number, takenKeys: readonly string[]) {
  return keyFromName(label, NEW_COLUMN_KEY, takenKeys) || copyName(`${NEW_COLUMN_KEY}_${index + 1}`, takenKeys);
}

export function newColumnKey(takenKeys: readonly string[]) {
  for (let index = takenKeys.length + 1; ; index++) {
    const key = `${NEW_COLUMN_KEY}_${index}`;
    if (!takenKeys.includes(key)) {
      return key;
    }
  }
}

export function newTable(tables: readonly SheetTable[], requestedKey?: string): SheetTable {
  const columns: TableColumn[] = [
    { key: "key", label: "", type: "number" },
    { key: "value", label: "", type: "number" },
  ];
  return {
    key:
      requestedKey ??
      copyName(
        NEW_TABLE_KEY,
        tables.map((table) => table.key),
      ),
    matching: "exact",
    columns,
    rows: Array.from({ length: NEW_TABLE_ROWS }, () => columns.map((column) => defaultCell(column.type))),
  };
}

export function referencedResourceKeys(table: Pick<SheetTable, "columns" | "rows">): { tab: string; key: string }[] {
  return table.columns.flatMap((column, index) =>
    isReferenceColumnType(column.type)
      ? table.rows.flatMap((row) => {
          const cell = row[index];
          return typeof cell === "string" ? [{ tab: column.type, key: cell }] : [];
        })
      : [],
  );
}

export function renameCellReferences<Table extends Pick<SheetTable, "columns" | "rows">>(table: Table, tab: string, names: ReadonlyMap<string, string>): Table {
  const renamedColumns = new Set(table.columns.flatMap((column, index) => (column.type === tab ? [index] : [])));
  if (renamedColumns.size === 0) {
    return table;
  }
  return {
    ...table,
    rows: table.rows.map((row) => row.map((cell, index) => (renamedColumns.has(index) && typeof cell === "string" ? (names.get(cell) ?? cell) : cell))),
  };
}

export interface ImportedColumns {
  columns: TableColumn[];
  rows: TableCell[][];
}

export function importedColumns(
  labels: readonly string[],
  body: readonly (readonly string[])[],
  takenKeys: readonly string[] = [],
  decimalComma = false,
): ImportedColumns {
  const width = Math.max(labels.length, ...body.map((row) => row.length));
  const keys = [...takenKeys];
  const columns = Array.from({ length: width }, (_, index): TableColumn => {
    const label = (labels[index] ?? "").trim();
    const key = columnKeyFromLabel(label, index + takenKeys.length, keys);
    keys.push(key);
    const type = detectColumnType(
      body.map((row) => row[index] ?? ""),
      decimalComma,
    );
    return { key, label: label === key ? "" : label, type };
  });
  return { columns, rows: body.map((row) => columns.map((column, index) => importedCell(row[index] ?? "", column.type, decimalComma))) };
}

export function tableFromCsv(text: string): ImportedColumns | undefined {
  const { rows, delimiter } = parseCsv(text);
  const [header, ...body] = rows;
  return header === undefined ? undefined : importedColumns(header, body, [], delimiter === ";");
}

function duplicateKeys(keys: readonly string[]) {
  return [...new Set(keys.filter((key, index) => keys.indexOf(key) !== index))];
}
