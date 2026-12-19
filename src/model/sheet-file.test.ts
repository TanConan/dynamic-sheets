import { describe, expect, it } from "vitest";

import { createElement, createOption } from "@/model/elements";
import { createSheet, matchPageSizePreset, type Sheet } from "@/model/sheet";
import { BUILT_IN_STYLE_KEYS } from "@/model/sheet-styles";
import { migrateSheet, parseSheetFile, readSheet, serializeSheet, type Migration } from "@/model/sheet-file";

function sampleSheet(): Sheet {
  const sheet = createSheet("Page 1");
  const page = sheet.layout.pages[0];
  const quantity = createElement("number", { x: 1, y: 1 });
  page?.elements.push(quantity, createElement("textarea", { x: 1, y: 4 }));
  sheet.name = "Order";
  sheet.values[quantity.id] = 3;
  return sheet;
}

describe("sheet files", () => {
  it("round-trips a sheet through serialization", () => {
    const sheet = sampleSheet();
    expect(parseSheetFile(serializeSheet(sheet))).toEqual({ ok: true, sheet, files: {} });
  });

  it("writes the embedded files after the sheet and reads them separately", () => {
    const sheet = sampleSheet();
    const files = { ["a".repeat(64)]: "data:image/png;base64,AAAA" };
    const text = serializeSheet(sheet, files);
    expect(JSON.parse(text)).toMatchObject({ files });
    expect(parseSheetFile(text)).toEqual({ ok: true, sheet, files });
    expect(serializeSheet(sheet)).not.toContain('"files"');
    expect(readSheet({ ...sheet, files: { nope: "data:," } })).toMatchObject({
      ok: false,
      error: { code: "invalidSheet", issues: [expect.stringContaining("files")] },
    });
  });

  it("creates new sheets with an A4 page", () => {
    expect(matchPageSizePreset(createSheet("Page 1").layout.page)).toBe("a4");
  });

  it("rejects invalid JSON", () => {
    expect(parseSheetFile("{ nope")).toEqual({ ok: false, error: { code: "invalidJson" } });
  });

  it("rejects files of another format", () => {
    expect(readSheet({ format: "something-else", version: 1 })).toEqual({ ok: false, error: { code: "notASheet" } });
    expect(readSheet([])).toEqual({ ok: false, error: { code: "notASheet" } });
  });

  it("rejects files from a newer version", () => {
    expect(readSheet({ ...createSheet("Page 1"), version: 99 })).toEqual({ ok: false, error: { code: "unsupportedVersion", version: 99 } });
  });

  it("reports schema violations", () => {
    const sheet = sampleSheet();
    const broken = { ...sheet, layout: { ...sheet.layout, grid: { cellSize: -1 } } };
    const result = readSheet(broken);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatchObject({ code: "invalidSheet", issues: [expect.stringContaining("layout.grid.cellSize")] });
  });

  it("rejects duplicate color keys and adds missing theme colors and built-in styles", () => {
    const sheet = sampleSheet();
    const colors = sheet.resources.colors;
    expect(readSheet({ ...sheet, resources: { colors: [...colors, { key: "red", light: "#000000" }] } })).toMatchObject({
      ok: false,
      error: { code: "invalidSheet", issues: [expect.stringContaining("Duplicate color")] },
    });
    const repaired = readSheet({
      ...sheet,
      resources: { colors: colors.filter((color) => color.key !== "paper"), styles: [{ key: "h1", style: "{fontSize: 30}" }] },
    });
    expect(repaired.ok && repaired.sheet.resources.colors.find((color) => color.key === "paper")).toEqual({ key: "paper", light: "#ffffff" });
    expect(repaired.ok && repaired.sheet.resources.styles.map((style) => style.key)).toEqual(BUILT_IN_STYLE_KEYS);
    expect(repaired.ok && repaired.sheet.resources.styles.find((style) => style.key === "h1")?.style).toBe("{fontSize: 30}");
  });

  it("reads sheets without icons and rejects duplicate, built-in or invalid custom icons", () => {
    const sheet = sampleSheet();
    const icon = { key: "aura", file: "a".repeat(64) };
    expect(readSheet({ ...sheet, resources: { colors: sheet.resources.colors } })).toMatchObject({ ok: true, sheet: { resources: { icons: [] } } });
    expect(readSheet({ ...sheet, resources: { ...sheet.resources, icons: [icon, icon] } })).toMatchObject({
      ok: false,
      error: { code: "invalidSheet", issues: [expect.stringContaining("Duplicate icon")] },
    });
    expect(readSheet({ ...sheet, resources: { ...sheet.resources, icons: [{ ...icon, key: "heart" }] } })).toMatchObject({
      ok: false,
      error: { code: "invalidSheet", issues: [expect.stringContaining("built in")] },
    });
    expect(readSheet({ ...sheet, resources: { ...sheet.resources, icons: [{ ...icon, file: "aura.svg" }] } })).toMatchObject({ ok: false });
  });

  it("rejects duplicate ids", () => {
    const sheet = sampleSheet();
    const page = sheet.layout.pages[0];
    const element = page?.elements[0];
    if (page === undefined || element === undefined) {
      throw new Error("Sample sheet is missing elements");
    }
    page.elements.push({ ...element });
    expect(readSheet(sheet)).toMatchObject({ ok: false, error: { code: "invalidSheet" } });
  });

  it("rejects empty and duplicate option keys", () => {
    for (const keys of [[""], ["a", "a"]]) {
      const sheet = sampleSheet();
      const select = createElement("choice", { x: 1, y: 10 });
      select.options = keys.map((key) => createOption(key, key));
      sheet.layout.pages[0]?.elements.push(select);
      expect(readSheet(sheet)).toMatchObject({ ok: false, error: { code: "invalidSheet" } });
    }
  });

  it("rejects duplicate option ids", () => {
    const sheet = sampleSheet();
    const select = createElement("choice", { x: 1, y: 10 });
    const option = createOption("a", "A");
    select.options = [option, { ...option, key: "b" }];
    sheet.layout.pages[0]?.elements.push(select);
    expect(readSheet(sheet)).toMatchObject({ ok: false, error: { code: "invalidSheet" } });
  });
});

describe("migrateSheet", () => {
  const migrations = new Map<number, Migration>([
    [1, (sheet) => ({ ...sheet, title: sheet.name })],
    [2, ({ title, ...sheet }) => ({ ...sheet, meta: { title } })],
  ]);

  it("applies every migration step in order and bumps the version", () => {
    expect(migrateSheet({ version: 1, name: "Order" }, 1, 3, migrations)).toEqual({ version: 3, name: "Order", meta: { title: "Order" } });
  });

  it("starts at the version of the file", () => {
    expect(migrateSheet({ version: 2, title: "Order" }, 2, 3, migrations)).toEqual({ version: 3, meta: { title: "Order" } });
  });

  it("fails loudly when a migration is missing", () => {
    expect(() => migrateSheet({ version: 1 }, 1, 4, migrations)).toThrow("Missing sheet migration from version 3");
  });
});
