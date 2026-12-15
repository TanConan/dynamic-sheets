import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { THEME_COLOR_KEYS } from "@/model/sheet-colors";
import { useColorStore } from "@/stores/color-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  return { sheet: useSheetStore(), colors: useColorStore(), history: useHistoryStore() };
}

function keys(sheet: ReturnType<typeof useSheetStore>) {
  return sheet.colors.map((color) => color.key);
}

describe("color store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds a color with the first free key as one undo step", () => {
    const { sheet, colors, history } = setup();
    colors.add();
    expect(colors.key).toBe("color");
    colors.light = "#123456";
    colors.save();
    expect(sheet.findColor("color")).toEqual({ key: "color", light: "#123456" });
    expect(colors.isEditing).toBe(false);
    history.undo();
    expect(sheet.findColor("color")).toBeUndefined();
  });

  it("keeps whether it adds or edits after closing, so the closing dialog does not change", () => {
    const { colors } = setup();
    colors.add();
    colors.cancel();
    expect(colors.isEditing).toBe(false);
    expect(colors.isAdding).toBe(true);
    colors.edit("primary");
    colors.cancel();
    expect(colors.isAdding).toBe(false);
    expect(colors.isTheme).toBe(true);
  });

  it("does not save a taken or invalid key", () => {
    const { sheet, colors } = setup();
    colors.edit("red");
    colors.key = "blue";
    expect(colors.keyProblem).toBe("taken");
    colors.save();
    expect(colors.isEditing).toBe(true);
    colors.key = "1st";
    expect(colors.keyProblem).toBe("invalid");
    colors.cancel();
    expect(sheet.findColor("red")).toBeDefined();
  });

  it("renames and changes a color, keeping its place", () => {
    const { sheet, colors } = setup();
    const index = keys(sheet).indexOf("red");
    colors.edit("red");
    colors.key = "crimson";
    colors.dark = "#550000";
    colors.save();
    expect(sheet.colors[index]).toEqual({ key: "crimson", light: "#ef4444", dark: "#550000" });
  });

  it("keeps the key of a theme color and never removes it", () => {
    const { sheet, colors } = setup();
    colors.edit("primary");
    expect(colors.isTheme).toBe(true);
    colors.light = "#aa0000";
    colors.save();
    expect(sheet.findColor("primary")?.light).toBe("#aa0000");
    colors.edit("primary");
    colors.remove();
    expect(sheet.findColor("primary")).toBeDefined();
  });

  it("removes a color as one undo step", () => {
    const { sheet, colors, history } = setup();
    colors.edit("red");
    colors.remove();
    expect(sheet.findColor("red")).toBeUndefined();
    history.undo();
    expect(sheet.findColor("red")).toBeDefined();
  });

  it("moves colors below the pinned theme colors", () => {
    const { sheet, colors, history } = setup();
    colors.move("blue", 0);
    expect(keys(sheet).slice(0, THEME_COLOR_KEYS.length + 1)).toEqual([...THEME_COLOR_KEYS, "blue"]);
    history.undo();
    expect(keys(sheet)[THEME_COLOR_KEYS.length]).toBe("red");
  });

  it("renames every reference with the key, as one undo step", () => {
    const { sheet, colors, history } = setup();
    const text = sheet.addElement(sheet.pages[0]?.id ?? "", "text", { x: 0, y: 0 });
    sheet.updateElement(text?.id ?? "", { content: "${#color.red}", style: "{color: #color.red}" });
    history.commit();

    colors.edit("red");
    colors.key = "crimson";
    colors.save();
    expect(sheet.findElement(text?.id ?? "")).toMatchObject({ content: "${#color.crimson}", style: "{color: #color.crimson}" });
    history.undo();
    expect(sheet.findElement(text?.id ?? "")).toMatchObject({ content: "${#color.red}", style: "{color: #color.red}" });
  });

  it("asks before removing a used color and adds an unknown one with its key", () => {
    const { sheet, colors } = setup();
    const text = sheet.addElement(sheet.pages[0]?.id ?? "", "text", { x: 0, y: 0 });
    sheet.updateElement(text?.id ?? "", { content: "${#color.red}" });

    colors.edit("red");
    expect(colors.editedUses).toHaveLength(1);
    colors.remove();
    expect(colors.confirmingRemoval).toBe(true);
    expect(sheet.findColor("red")).toBeDefined();
    colors.cancelRemove();
    colors.remove();
    colors.confirmRemove();
    expect(sheet.findColor("red")).toBeUndefined();
    expect(colors.isEditing).toBe(false);

    colors.add("red");
    expect(colors.key).toBe("red");
    colors.save();
    expect(sheet.findColor("red")).toBeDefined();
  });
});
