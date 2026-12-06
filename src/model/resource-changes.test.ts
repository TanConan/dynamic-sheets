import { describe, expect, it } from "vitest";

import { colorKind } from "@/model/resource-kinds";
import { resourceChanges } from "@/model/resource-changes";
import { createSheet, type Sheet } from "@/model/sheet";
import type { SheetColor } from "@/model/sheet-colors";

function sheetWith(colors: SheetColor[]): Sheet {
  return { ...createSheet("Page 1"), resources: { colors } };
}

const red = { key: "red", light: "#ff0000" };
const blue = { key: "blue", light: "#0000ff" };

describe("resource changes", () => {
  it("finds restored, removed and changed resources", () => {
    const before = sheetWith([red, blue]);
    expect(resourceChanges(before, sheetWith([red]), {}, [colorKind])).toEqual([{ tab: "colors", key: "blue", effect: "removed" }]);
    expect(resourceChanges(sheetWith([red]), before, {}, [colorKind])).toEqual([{ tab: "colors", key: "blue", effect: "restored" }]);
    expect(resourceChanges(before, sheetWith([red, { ...blue, dark: "#000080" }]), {}, [colorKind])).toEqual([
      { tab: "colors", key: "blue", effect: "changed" },
    ]);
  });

  it("follows the renames of the step", () => {
    const renames = [{ tab: "colors", from: "red", to: "crimson" }];
    expect(resourceChanges(sheetWith([red]), sheetWith([{ ...red, key: "crimson" }]), { renames }, [colorKind])).toEqual([
      { tab: "colors", key: "crimson", effect: "renamed", from: "red" },
    ]);
  });

  it("reports a new order once", () => {
    expect(resourceChanges(sheetWith([red, blue]), sheetWith([blue, red]), {}, [colorKind])).toEqual([{ tab: "colors", key: "", effect: "reordered" }]);
  });

  it("names the moved resource of the step in a new order", () => {
    const moves = [{ tab: "colors", key: "red" }];
    expect(resourceChanges(sheetWith([red, blue]), sheetWith([blue, red]), { moves }, [colorKind])).toEqual([
      { tab: "colors", key: "red", effect: "reordered" },
    ]);
  });

  it("reports renames of tabs without stored resources from the step", () => {
    const sheet = sheetWith([red]);
    expect(resourceChanges(sheet, sheet, { renames: [{ tab: "variables", from: "hp", to: "health" }] }, [colorKind])).toEqual([
      { tab: "variables", key: "health", effect: "renamed", from: "hp" },
    ]);
  });

  it("finds nothing when no resource changed", () => {
    expect(resourceChanges(sheetWith([red]), sheetWith([red]), {}, [colorKind])).toEqual([]);
  });
});
