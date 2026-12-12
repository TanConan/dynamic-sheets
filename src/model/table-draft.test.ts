import { describe, expect, it } from "vitest";

import type { SheetTable } from "@/model/sheet-tables";
import {
  cellProblemOf,
  changeColumnType,
  columnChanges,
  committedCellText,
  draftOf,
  hasProblems,
  importCsv,
  insertColumn,
  misfitCount,
  pasteCells,
  removeColumn,
  tableOfDraft,
  type TableDraft,
} from "@/model/table-draft";

function ids() {
  let next = 0;
  return () => `id${++next}`;
}

const weapons: SheetTable = {
  key: "weapons",
  matching: "exact",
  columns: [
    { key: "name", label: "Weapon", type: "text" },
    { key: "damage", label: "", type: "number" },
    { key: "icon", label: "", type: "icon" },
    { key: "heavy", label: "", type: "boolean" },
  ],
  rows: [
    ["Sword", 8, "sword", true],
    ["Dagger", 4, null, null],
  ],
};

function texts(draft: TableDraft) {
  return draft.rows.map((row) => draft.columns.map((column) => row.cells[column.id] ?? null));
}

describe("table drafts", () => {
  it("holds the cells as text and turns them back into the table", () => {
    const draft = draftOf(weapons, ids());
    expect(texts(draft)).toEqual([
      ["Sword", "8", "sword", "true"],
      ["Dagger", "4", null, null],
    ]);
    expect(tableOfDraft(draft)).toEqual(weapons);
  });

  it("commits an erased number as 0, an erased text as empty text and an erased key as empty", () => {
    expect(committedCellText("", "number")).toBe("0");
    expect(committedCellText(" 1.5 ", "number")).toBe("1.5");
    expect(committedCellText("", "text")).toBe("");
    expect(committedCellText(" ", "icon")).toBeNull();
    expect(committedCellText(null, "number")).toBeNull();
  });

  it("marks cells that do not fit their column or name a missing resource, and blocks duplicate column keys", () => {
    const isKnown = (_type: string, key: string) => key !== "nothere";
    expect(cellProblemOf("1,5", "number", isKnown)).toBe("notANumber");
    expect(cellProblemOf("maybe", "boolean", isKnown)).toBe("notABoolean");
    expect(cellProblemOf("2nd", "icon", isKnown)).toBe("invalidKey");
    expect(cellProblemOf("nothere", "icon", isKnown)).toBe("unknownResource");
    expect(cellProblemOf(null, "number", isKnown)).toBeUndefined();

    const draft = draftOf(weapons, ids());
    expect(hasProblems(draft)).toBe(false);
    const [first, second] = draft.columns;
    if (first === undefined || second === undefined) {
      throw new Error("Missing columns");
    }
    second.key = first.key;
    expect(hasProblems(draft)).toBe(true);
  });

  it("saves cells that name a missing resource, but not cells the column cannot hold", () => {
    const draft = draftOf(weapons, ids());
    const icon = insertColumn(draft, 0, ids(), "icon");
    const row = draft.rows[0];
    if (row === undefined) {
      throw new Error("Missing row");
    }
    row.cells[icon.id] = "nothere";
    expect(hasProblems(draft)).toBe(false);
    row.cells[icon.id] = "2nd";
    expect(hasProblems(draft)).toBe(true);
  });

  it("names renamed and removed columns, and the old first column when it no longer comes first", () => {
    const draft = draftOf(weapons, ids());
    const [name, damage] = draft.columns;
    if (name === undefined || damage === undefined) {
      throw new Error("Missing columns");
    }
    damage.key = "dmg";
    expect(columnChanges(weapons, draft)).toEqual({ names: new Map([["damage", "dmg"]]), removed: [] });

    name.key = "title";
    draft.columns = [damage, ...draft.columns.filter((column) => column !== damage)];
    expect(columnChanges(weapons, draft)).toEqual({
      names: new Map([
        ["damage", "dmg"],
        ["name", "title"],
      ]),
      removed: [],
      firstColumn: "title",
    });

    removeColumn(draft, name.id);
    expect(columnChanges(weapons, draft)).toMatchObject({ removed: ["name"], firstColumn: "name" });
  });

  it("asks before a type change only for the cells that do not fit, and empties empty text", () => {
    const draft = draftOf(weapons, ids());
    const name = draft.columns[0];
    if (name === undefined) {
      throw new Error("Missing column");
    }
    const row = draft.rows[1];
    if (row !== undefined) {
      row.cells[name.id] = "";
    }
    expect(misfitCount(draft, name, "number")).toBe(1);
    changeColumnType(draft, name, "number");
    expect(texts(draft).map((cells) => cells[0])).toEqual(["Sword", null]);
  });

  it("inserts columns with a free key and pastes a block of cells, growing the table", () => {
    const draft = draftOf(weapons, ids());
    const inserted = insertColumn(draft, 1, ids());
    expect(inserted).toMatchObject({ key: "column_5", type: "text" });
    expect(texts(draft)[0]?.[1]).toBe("");

    const newId = ids();
    pasteCells(
      draft,
      1,
      3,
      [
        ["10", "no", "extra", "1"],
        ["x", "-", "more", "-"],
      ],
      () => `pasted-${newId()}`,
    );
    expect(draft.columns.slice(5).map((column) => column.type)).toEqual(["text", "number"]);
    expect(draft.rows).toHaveLength(3);
    expect(texts(draft)[0]?.slice(5)).toEqual(["", "0"]);
    expect(texts(draft)[1]?.slice(3)).toEqual(["10", "false", "extra", "1"]);
    expect(texts(draft)[2]?.slice(3)).toEqual(["x", null, "more", null]);
  });

  it("replaces the grid with imported CSV and keeps columns of the same key", () => {
    const draft = draftOf(weapons, ids());
    expect(importCsv(draft, "Name;Damage;2nd\nAxe;1,5;\n", ids())).toBe(true);
    expect(draft.columns.map(({ key, label, type, original }) => ({ key, label, type, original }))).toEqual([
      { key: "name", label: "Name", type: "text", original: "name" },
      { key: "damage", label: "Damage", type: "number", original: "damage" },
      { key: "column_2nd", label: "2nd", type: "text", original: undefined },
    ]);
    expect(texts(draft)).toEqual([["Axe", "1.5", null]]);
    expect(importCsv(draft, "", ids())).toBe(false);
  });
});
