import { valuesEqual, type Value } from "@/script/values";

export const COLUMN_TYPES = ["number", "text", "template", "boolean", "color", "icon", "image"] as const;

export type ColumnType = (typeof COLUMN_TYPES)[number];

export type ReferenceColumnType = Extract<ColumnType, "color" | "icon" | "image">;

export const TABLE_MATCHINGS = ["exact", "threshold"] as const;

export type TableMatching = (typeof TABLE_MATCHINGS)[number];

export type TableCell = number | string | boolean | null;

export interface LookupColumn {
  readonly key: string;
  readonly type: ColumnType;
}

export interface LookupTable {
  readonly matching: TableMatching;
  readonly columns: readonly LookupColumn[];
  readonly rows: readonly (readonly TableCell[])[];
}

export function isReferenceColumnType(type: string): type is ReferenceColumnType {
  return type === "color" || type === "icon" || type === "image";
}

export function matchingRowIndex(table: LookupTable, columnIndex: number, keyOf: (cell: TableCell) => Value | undefined, value: Value): number | undefined {
  if (table.matching === "exact") {
    const index = table.rows.findIndex((row) => {
      const key = keyOf(row[columnIndex] ?? null);
      return key !== undefined && valuesEqual(key, value);
    });
    return index === -1 ? undefined : index;
  }
  let best: { index: number; key: number } | undefined;
  table.rows.forEach((row, index) => {
    const key = row[columnIndex];
    if (typeof key === "number" && typeof value === "number" && key <= value && (best === undefined || key > best.key)) {
      best = { index, key };
    }
  });
  return best?.index;
}
