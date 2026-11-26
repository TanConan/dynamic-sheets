import { z } from "zod";

import { CURRENT_SHEET_VERSION, SHEET_FORMAT, sheetSchema, type Sheet } from "@/model/sheet";

export type SheetFileError =
  { code: "invalidJson" } | { code: "notASheet" } | { code: "unsupportedVersion"; version: number } | { code: "invalidSheet"; issues: string[] };

export type SheetFileResult = { ok: true; sheet: Sheet } | { ok: false; error: SheetFileError };

export type SheetData = Record<string, unknown>;

export type Migration = (sheet: SheetData) => SheetData;

export const sheetMigrations: ReadonlyMap<number, Migration> = new Map();

export const SHEET_FILE_EXTENSION = ".sheet.json";

const headerSchema = z.looseObject({
  format: z.literal(SHEET_FORMAT),
  version: z.int().positive(),
});

export function serializeSheet(sheet: Sheet) {
  return `${JSON.stringify(sheet, null, 2)}\n`;
}

export function parseSheetFile(text: string): SheetFileResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: { code: "invalidJson" } };
  }
  return readSheet(data);
}

export function readSheet(data: unknown): SheetFileResult {
  const header = headerSchema.safeParse(data);
  if (!header.success) {
    return { ok: false, error: { code: "notASheet" } };
  }

  const { version } = header.data;
  if (version > CURRENT_SHEET_VERSION) {
    return { ok: false, error: { code: "unsupportedVersion", version } };
  }

  const parsed = sheetSchema.safeParse(migrateSheet(header.data, version, CURRENT_SHEET_VERSION));
  if (!parsed.success) {
    return { ok: false, error: { code: "invalidSheet", issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) } };
  }

  return { ok: true, sheet: parsed.data };
}

export function migrateSheet(data: SheetData, fromVersion: number, toVersion: number, migrations: ReadonlyMap<number, Migration> = sheetMigrations): SheetData {
  let migrated = data;
  for (let version = fromVersion; version < toVersion; version++) {
    const migration = migrations.get(version);
    if (migration === undefined) {
      throw new Error(`Missing sheet migration from version ${version}`);
    }
    migrated = { ...migration(migrated), version: version + 1 };
  }
  return migrated;
}
