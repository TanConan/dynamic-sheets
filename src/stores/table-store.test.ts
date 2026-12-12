import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import type { ElementOfType } from "@/model/elements";
import type { SheetTable } from "@/model/sheet-tables";
import type { RenderedPart } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useTableStore } from "@/stores/table-store";

const weapons: SheetTable = {
  key: "weapons",
  matching: "exact",
  columns: [
    { key: "name", label: "Weapon", type: "text" },
    { key: "damage", label: "", type: "number" },
    { key: "icon", label: "", type: "icon" },
  ],
  rows: [
    ["Sword", 8, "sword"],
    ["Dagger", 4, null],
  ],
};

const bladeFile = "a".repeat(64);

function setup() {
  const sheet = useSheetStore();
  const pageId = sheet.pages[0]?.id ?? "";
  function addText(content: string) {
    const element = sheet.addElement(pageId, "text", { x: 0, y: 0 });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    sheet.replaceElement({ ...element, content });
    return element.id;
  }
  function contentOf(elementId: string) {
    return (sheet.findElement(elementId) as ElementOfType<"text">).content;
  }
  return { sheet, tables: useTableStore(), script: useScriptStore(), history: useHistoryStore(), addText, contentOf };
}

function text(parts: RenderedPart[]) {
  return parts.map((part) => (part.kind === "error" ? `<${part.error.code}>` : part.text)).join("");
}

describe("table store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds a new table on save as one undo step", () => {
    const { sheet, tables, history } = setup();
    tables.startAdding();
    expect(tables.draft.key).toBe("table");
    expect(tables.draft.columns.map((column) => column.key)).toEqual(["key", "value"]);
    expect(tables.draft.rows).toHaveLength(3);

    tables.save();
    expect(sheet.tables.map((table) => table.key)).toEqual(["table"]);
    expect(sheet.tables[0]?.rows[0]).toEqual([0, 0]);
    history.undo();
    expect(sheet.tables).toEqual([]);
  });

  it("looks values up from the sheet's tables", () => {
    const { sheet, script, addText } = setup();
    sheet.addTables([weapons]);
    const id = addText('${#table.weapons.damage["Sword"]} ${#table.weapons["Dagger"].damage} ${#table.weapons.icon["Dagger"]}');
    expect(text(script.contentOf(id))).toBe("8 4 <emptyTableCell>");
  });

  it("renames the table and its columns in every lookup on save, and keeps lookups by the first column", () => {
    const { sheet, tables, addText, contentOf } = setup();
    sheet.addTables([weapons]);
    const id = addText('${#table.weapons.damage["Sword"]} ${#table.weapons.damage[name: "Dagger"]} ${#table.weapons["Sword"].damage}');

    tables.edit("weapons");
    tables.setKey("arms");
    const [name, damage] = tables.draft.columns;
    if (name === undefined || damage === undefined) {
      throw new Error("Missing columns");
    }
    tables.editColumn(name.id);
    tables.setColumnKey("title");
    tables.editColumn(damage.id);
    tables.setColumnKey("dmg");
    tables.moveColumn(damage.id, 0);
    tables.save();

    expect(tables.isEditing).toBe(false);
    expect(sheet.tables[0]?.columns.map((column) => column.key)).toEqual(["dmg", "title", "icon"]);
    expect(contentOf(id)).toBe('${#table.arms.dmg[title: "Sword"]} ${#table.arms.dmg[title: "Dagger"]} ${#table.arms[title: "Sword"].damage}');
  });

  it("asks before removing a column that is looked up", () => {
    const { sheet, tables, addText } = setup();
    sheet.addTables([weapons]);
    addText('${#table.weapons.damage["Sword"]}');
    tables.edit("weapons");
    const damage = tables.draft.columns[1];
    if (damage === undefined) {
      throw new Error("Missing column");
    }
    tables.deleteColumn(damage.id);
    tables.save();

    expect(tables.confirmingColumnRemoval).toBe(true);
    expect(tables.removedColumnUses.map((entry) => [entry.column, entry.uses.length])).toEqual([["damage", 1]]);
    expect(sheet.tables[0]?.columns).toHaveLength(3);
    tables.confirmColumnRemoval();
    expect(sheet.tables[0]?.columns.map((column) => column.key)).toEqual(["name", "icon"]);
  });

  it("blocks save while a cell does not fit its column, but saves cells that name a missing resource", () => {
    const { sheet, tables, script } = setup();
    sheet.addTables([weapons]);
    tables.edit("weapons");
    expect(tables.canSave).toBe(true);
    const [row] = tables.draft.rows;
    const icon = tables.draft.columns[2];
    if (row === undefined || icon === undefined) {
      throw new Error("Missing cell");
    }
    tables.setCell(row.id, icon.id, "2nd");
    expect(tables.problemOf(row, icon)).toBe("invalidKey");
    expect(tables.canSave).toBe(false);
    tables.setCell(row.id, icon.id, "nothere");
    expect(tables.problemOf(row, icon)).toBe("unknownResource");
    expect(tables.canSave).toBe(true);
    tables.save();
    expect(sheet.tables[0]?.rows[0]?.[2]).toBe("nothere");
    expect(script.unknownResources.icon.map((entry) => entry.key)).toEqual(["nothere"]);
  });

  it("counts cells as uses of the resources they name and renames them with the resource", () => {
    const { sheet, script } = setup();
    sheet.addTables([{ ...weapons, rows: [["Sword", 8, "blade"]] }]);
    expect(script.usesOf("#icon.blade")).toEqual([{ kind: "table", target: "#icon.blade", table: "weapons", column: "icon", rows: [0] }]);
    expect(script.unknownResources.icon.map((entry) => entry.key)).toEqual(["blade"]);

    sheet.renameReferences({ kind: "references", tab: "icon", names: new Map([["blade", "sword"]]) });
    expect(sheet.tables[0]?.rows[0]).toEqual(["Sword", 8, "sword"]);
    expect(script.unknownResources.icon).toEqual([]);
  });

  it("lists unknown tables and copies the resources a table needs along with the elements", () => {
    const { sheet, script, addText } = setup();
    const id = addText("${#table.missing[1]} ${#table.weapons.damage[1]}");
    expect(script.unknownResources.table.map((entry) => entry.key)).toEqual(["missing", "weapons"]);

    sheet.addIcons([{ key: "blade", file: bladeFile }]);
    sheet.addTables([{ ...weapons, rows: [["Sword", 8, "blade"]] }]);
    expect(script.unknownResources.table.map((entry) => entry.key)).toEqual(["missing"]);
    expect(script.referencedResources([id])).toEqual({
      icons: { blade: { file: bladeFile } },
      tables: { weapons: { matching: "exact", columns: weapons.columns, rows: [["Sword", 8, "blade"]] } },
    });
  });
});
