import { describe, expect, it } from "vitest";

import { colorKind, iconKind } from "@/model/resource-kinds";
import { resourceChanges, sheetChanges } from "@/model/sheet-changes";
import { groupChangeKind } from "@/model/sheet-groups";
import { createElement } from "@/model/elements";
import { createPage, createSheet, type Sheet } from "@/model/sheet";
import type { SheetColor } from "@/model/sheet-colors";

function sheetWith(colors: SheetColor[]): Sheet {
  return { ...createSheet("Page 1"), resources: { colors, icons: [], images: [], tables: [], styles: [], groups: [], functions: [] } };
}

const red = { key: "red", light: "#ff0000" };
const blue = { key: "blue", light: "#0000ff" };

describe("sheet changes", () => {
  it("finds restored, removed and changed resources", () => {
    const before = sheetWith([red, blue]);
    expect(resourceChanges(before, sheetWith([red]), {}, [colorKind])).toEqual([{ subject: "colors", key: "blue", effect: "removed" }]);
    expect(resourceChanges(sheetWith([red]), before, {}, [colorKind])).toEqual([{ subject: "colors", key: "blue", effect: "restored" }]);
    expect(resourceChanges(before, sheetWith([red, { ...blue, dark: "#000080" }]), {}, [colorKind])).toEqual([
      { subject: "colors", key: "blue", effect: "changed" },
    ]);
  });

  it("follows the renames of the step", () => {
    const renames = [{ subject: "colors", from: "red", to: "crimson" }];
    expect(resourceChanges(sheetWith([red]), sheetWith([{ ...red, key: "crimson" }]), { renames }, [colorKind])).toEqual([
      { subject: "colors", key: "crimson", effect: "renamed", from: "red" },
    ]);
  });

  it("reports a new order once", () => {
    expect(resourceChanges(sheetWith([red, blue]), sheetWith([blue, red]), {}, [colorKind])).toEqual([{ subject: "colors", key: "", effect: "reordered" }]);
  });

  it("names the moved resource of the step in a new order", () => {
    const moves = [{ subject: "colors", key: "red" }];
    expect(resourceChanges(sheetWith([red, blue]), sheetWith([blue, red]), { moves }, [colorKind])).toEqual([
      { subject: "colors", key: "red", effect: "reordered" },
    ]);
  });

  it("reports renames of tabs without stored resources from the step", () => {
    const sheet = sheetWith([red]);
    expect(resourceChanges(sheet, sheet, { renames: [{ subject: "variables", from: "hp", to: "health" }] }, [colorKind])).toEqual([
      { subject: "variables", key: "health", effect: "renamed", from: "hp" },
    ]);
  });

  it("finds the changes of custom icons", () => {
    const shield = { key: "shield_2", file: "a".repeat(64) };
    const before = { ...sheetWith([]), resources: { colors: [], icons: [shield], images: [], tables: [], styles: [], groups: [], functions: [] } };
    const replaced = {
      ...before,
      resources: { colors: [], icons: [{ ...shield, file: "b".repeat(64) }], images: [], tables: [], styles: [], groups: [], functions: [] },
    };
    expect(resourceChanges(before, replaced, {}, [iconKind])).toEqual([{ subject: "icons", key: "shield_2", effect: "changed" }]);
    expect(resourceChanges(before, sheetWith([]), {}, [iconKind])).toEqual([{ subject: "icons", key: "shield_2", effect: "removed" }]);
  });

  it("finds nothing when no resource changed", () => {
    expect(resourceChanges(sheetWith([red]), sheetWith([red]), {}, [colorKind])).toEqual([]);
  });
  it("finds restored, removed, changed and moved elements, but not those of a removed page", () => {
    const sheet = createSheet("Page 1");
    const page = sheet.layout.pages[0];
    const second = createPage("Page 2");
    const number = { ...createElement("number", { x: 0, y: 0 }), name: "hp" };
    const text = createElement("text", { x: 0, y: 5 });
    const before: Sheet = {
      ...sheet,
      layout: {
        ...sheet.layout,
        pages: [
          { ...page!, elements: [number, text] },
          { ...second, elements: [createElement("text", { x: 0, y: 0 })] },
        ],
      },
    };
    const after: Sheet = { ...sheet, layout: { ...sheet.layout, pages: [{ ...page!, elements: [{ ...number, x: 3 }] }] } };
    expect(sheetChanges(before, after, {}, [colorKind])).toEqual([
      { subject: "elements", key: number.id, effect: "moved" },
      { subject: "elements", key: text.id, effect: "removed" },
      { subject: "pages", key: second.id, effect: "removed" },
    ]);
    expect(sheetChanges(after, { ...after, values: { [number.id]: 3 } }, {}, [colorKind])).toEqual([{ subject: "values", key: number.id, effect: "changed" }]);
    expect(sheetChanges(after, before, {}, [colorKind])).toEqual([
      { subject: "elements", key: number.id, effect: "moved" },
      { subject: "elements", key: text.id, effect: "restored" },
      { subject: "pages", key: second.id, effect: "restored" },
    ]);
  });

  it("finds renamed and reordered pages and changed settings", () => {
    const sheet = createSheet("Page 1");
    const first = sheet.layout.pages[0]!;
    const second = createPage("Page 2");
    const before: Sheet = { ...sheet, layout: { ...sheet.layout, pages: [first, second] } };
    const after: Sheet = {
      ...sheet,
      name: "Hero",
      layout: { ...sheet.layout, pages: [second, { ...first, name: "Front" }] },
    };
    expect(sheetChanges(before, after, { moves: [{ subject: "pages", key: second.id }] }, [colorKind])).toEqual([
      { subject: "pages", key: first.id, effect: "renamed", from: "Page 1" },
      { subject: "pages", key: second.id, effect: "reordered" },
      { subject: "sheetName", key: "", effect: "changed" },
    ]);
  });

  it("reports only the renames of a renaming step, not the references it rewrote", () => {
    const sheet = createSheet("Page 1");
    const page = sheet.layout.pages[0]!;
    const text = createElement("text", { x: 0, y: 0 });
    const before: Sheet = { ...sheet, layout: { ...sheet.layout, pages: [{ ...page, elements: [{ ...text, content: "${hp}" }] }] } };
    const after: Sheet = { ...sheet, layout: { ...sheet.layout, pages: [{ ...page, elements: [{ ...text, content: "${health}" }] }] } };
    expect(sheetChanges(before, after, { renames: [{ subject: "variables", from: "hp", to: "health" }] }, [colorKind])).toEqual([
      { subject: "variables", key: "health", effect: "renamed", from: "hp" },
    ]);
  });
  it("reports only a changed page size or cell size, not the elements it moved to fit", () => {
    const sheet = createSheet("Page 1");
    const page = sheet.layout.pages[0]!;
    const number = createElement("number", { x: 30, y: 0 });
    const before: Sheet = { ...sheet, layout: { ...sheet.layout, pages: [{ ...page, elements: [number] }] } };
    const after: Sheet = {
      ...sheet,
      layout: { ...sheet.layout, page: { width: 100, height: 297 }, pages: [{ ...page, elements: [{ ...number, x: 10 }] }] },
    };
    expect(sheetChanges(before, after, {}, [colorKind])).toEqual([{ subject: "pageSize", key: "", effect: "changed" }]);
    const coarser: Sheet = { ...after, layout: { ...after.layout, page: before.layout.page, grid: { cellSize: 10 } } };
    expect(sheetChanges(before, coarser, {}, [colorKind])).toEqual([{ subject: "cellSize", key: "", effect: "changed" }]);
  });

  it("finds added, changed and renamed groups", () => {
    const before = sheetWith([]);
    const spells = { id: "g", key: "spells", visibleWhen: "" };
    const added = { ...before, resources: { ...before.resources, groups: [spells] } };
    const changed = { ...before, resources: { ...before.resources, groups: [{ ...spells, visibleWhen: "true" }] } };
    const renamed = { ...before, resources: { ...before.resources, groups: [{ ...spells, key: "magic" }] } };
    expect(resourceChanges(before, added, {}, [groupChangeKind])).toEqual([{ subject: "groups", key: "spells", effect: "restored" }]);
    expect(resourceChanges(added, changed, {}, [groupChangeKind])).toEqual([{ subject: "groups", key: "spells", effect: "changed" }]);
    expect(resourceChanges(added, renamed, { renames: [{ subject: "groups", from: "spells", to: "magic" }] }, [groupChangeKind])).toEqual([
      { subject: "groups", key: "magic", effect: "renamed", from: "spells" },
    ]);
  });
});
