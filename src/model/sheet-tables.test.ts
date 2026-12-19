import { describe, expect, it } from "vitest";

import {
  cellFits,
  detectColumnType,
  importedColumns,
  newTable,
  parseCell,
  renameInTable,
  tableReferences,
  sheetTableSchema,
  tableFromCsv,
  tableKeyProblem,
} from "@/model/sheet-tables";

describe("table cells", () => {
  it("parses text by the column type", () => {
    expect(parseCell("+2", "number")).toEqual({ ok: true, cell: 2 });
    expect(parseCell(" 1.5 ", "number")).toEqual({ ok: true, cell: 1.5 });
    expect(parseCell("1,5", "number")).toEqual({ ok: false, problem: "notANumber" });
    expect(parseCell("1,5", "number", () => true, true)).toEqual({ ok: true, cell: 1.5 });
    expect(parseCell("1o", "number")).toEqual({ ok: false, problem: "notANumber" });
    expect(parseCell("", "text")).toEqual({ ok: true, cell: "" });
    expect(parseCell("Yes", "boolean")).toEqual({ ok: true, cell: true });
    expect(parseCell("maybe", "boolean")).toEqual({ ok: false, problem: "notABoolean" });
    expect(parseCell("heart", "icon", (key) => key === "heart")).toEqual({ ok: true, cell: "heart" });
    expect(parseCell("crown", "icon", (key) => key === "heart")).toEqual({ ok: false, problem: "unknownResource" });
    expect(parseCell("two words", "color")).toEqual({ ok: false, problem: "invalidKey" });
    expect(parseCell(null, "number")).toEqual({ ok: true, cell: null });
  });

  it("knows which stored cells fit a column", () => {
    expect(cellFits("number", 3)).toBe(true);
    expect(cellFits("number", "3")).toBe(false);
    expect(cellFits("boolean", null)).toBe(true);
    expect(cellFits("image", "map")).toBe(true);
    expect(cellFits("image", "a map")).toBe(false);
  });

  it("detects the type of a column from its filled cells", () => {
    expect(detectColumnType(["1", "+2", "—", ""])).toBe("number");
    expect(detectColumnType(["1,5", "2"])).toBe("text");
    expect(detectColumnType(["1,5", "2"], true)).toBe("number");
    expect(detectColumnType(["yes", "No", "-"])).toBe("boolean");
    expect(detectColumnType(["", "–"])).toBe("text");
  });
});

describe("tables", () => {
  it("validates stored tables", () => {
    const table = { key: "slots", matching: "threshold", columns: [{ key: "level", type: "number" }], rows: [[1], [null]] };
    expect(sheetTableSchema.safeParse(table).success).toBe(true);
    expect(sheetTableSchema.safeParse({ ...table, rows: [["1"]] }).success).toBe(false);
    expect(sheetTableSchema.safeParse({ ...table, rows: [[1, 2]] }).success).toBe(false);
    expect(sheetTableSchema.safeParse({ ...table, columns: [...table.columns, { key: "level", type: "text" }], rows: [] }).success).toBe(false);
  });

  it("starts a new table with two number columns and three rows of zeros", () => {
    expect(newTable([{ ...newTable([]) }])).toEqual({
      key: "table_2",
      matching: "exact",
      columns: [
        { key: "key", label: "", type: "number" },
        { key: "value", label: "", type: "number" },
      ],
      rows: [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
    });
  });

  it("checks table keys", () => {
    const tables = [newTable([])];
    expect(tableKeyProblem(tables, "table")).toBe("taken");
    expect(tableKeyProblem(tables, "table", "table")).toBeUndefined();
    expect(tableKeyProblem(tables, "1st")).toBe("invalid");
  });

  it("lists and renames the resources of reference cells", () => {
    const table = {
      columns: [
        { key: "name", label: "", type: "text" as const },
        { key: "icon", label: "", type: "icon" as const },
      ],
      rows: [
        ["heart", "heart"],
        ["sword", null],
      ],
    };
    expect(tableReferences(table)).toEqual([{ referenceTab: "icon", key: "heart" }]);
    expect(renameInTable(table, { kind: "references", tab: "icon", names: new Map([["heart", "love"]]) }).rows).toEqual([
      ["heart", "love"],
      ["sword", null],
    ]);
    expect(renameInTable(table, { kind: "references", tab: "color", names: new Map([["heart", "love"]]) })).toBe(table);
  });

  it("lists and renames the references and variables of template cells", () => {
    const table = {
      columns: [{ key: "text", label: "", type: "template" as const }],
      rows: [["${#icon.heart} Heal ${hp}"], [null]],
    };
    expect(tableReferences(table)).toEqual([{ referenceTab: "icon", key: "heart" }]);
    expect(renameInTable(table, { kind: "references", tab: "icon", names: new Map([["heart", "love"]]) }).rows).toEqual([["${#icon.love} Heal ${hp}"], [null]]);
    expect(renameInTable(table, { kind: "variable", from: "hp", to: "health" }).rows).toEqual([["${#icon.heart} Heal ${health}"], [null]]);
  });
});

describe("importing CSV", () => {
  it("takes the header as labels, derives keys and detects the types", () => {
    expect(tableFromCsv("Level,2nd,Name,Level,,Ready\n1,2,Ann,x,,yes\n3,—,Bob,y,,no")).toEqual({
      columns: [
        { key: "level", label: "Level", type: "number" },
        { key: "column_2nd", label: "2nd", type: "number" },
        { key: "name", label: "Name", type: "text" },
        { key: "level_2", label: "Level", type: "text" },
        { key: "column_5", label: "", type: "text" },
        { key: "ready", label: "Ready", type: "boolean" },
      ],
      rows: [
        [1, 2, "Ann", "x", null, true],
        [3, null, "Bob", "y", null, false],
      ],
    });
  });

  it("pads short rows and adds columns for long ones", () => {
    expect(tableFromCsv("level;bonus\n1;1,5;extra\n2")).toEqual({
      columns: [
        { key: "level", label: "", type: "number" },
        { key: "bonus", label: "", type: "number" },
        { key: "column_3", label: "", type: "text" },
      ],
      rows: [
        [1, 1.5, "extra"],
        [2, null, null],
      ],
    });
  });

  it("imports nothing from an empty text and keys new columns after existing ones", () => {
    expect(tableFromCsv("\n")).toBeUndefined();
    expect(importedColumns([], [["1"]], ["key", "value"]).columns).toEqual([{ key: "column_3", label: "", type: "number" }]);
  });
});
