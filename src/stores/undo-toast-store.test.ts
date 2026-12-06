import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { useColorStore } from "@/stores/color-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";
import { useResourceRenameStore } from "@/stores/resource-rename-store";

function setup() {
  return {
    sheet: useSheetStore(),
    colors: useColorStore(),
    history: useHistoryStore(),
    toasts: useToastStore(),
    dialogs: useDialogStore(),
  };
}

function lastToast(toasts: ReturnType<typeof useToastStore>) {
  return toasts.toasts.at(-1);
}

describe("undo toast", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("says what undo and redo do to a removed color", () => {
    const { colors, history, toasts } = setup();
    colors.edit("red");
    colors.remove();
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "Color red restored", tone: "success" });
    history.redo();
    expect(lastToast(toasts)).toMatchObject({ message: "Color red removed", tone: "warning" });
  });

  it("says when a change is undone and redone", () => {
    const { colors, history, toasts } = setup();
    colors.edit("primary");
    colors.light = "#aa0000";
    colors.save();
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "Color primary changed back", tone: "neutral" });
    history.redo();
    expect(lastToast(toasts)?.message).toBe("Color primary changed again");
  });

  it("names both keys of a renamed color", () => {
    const { colors, history, toasts } = setup();
    colors.edit("red");
    colors.key = "crimson";
    colors.save();
    history.undo();
    expect(lastToast(toasts)?.message).toBe("Color crimson renamed back to red");
    history.redo();
    expect(lastToast(toasts)?.message).toBe("Color red renamed to crimson again");
  });

  it("counts several resources", () => {
    const { sheet, history, toasts } = setup();
    sheet.removeColor("red");
    sheet.removeColor("blue");
    history.commit();
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "2 colors restored", tone: "success" });
  });

  it("toasts undone variable renames", () => {
    const { sheet, history, toasts } = setup();
    const pageId = sheet.pages[0]?.id ?? "";
    const element = sheet.addElement(pageId, "number", { x: 0, y: 0 });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    sheet.replaceElement({ ...element, name: "health" });
    history.commit();
    const renames = useResourceRenameStore();
    renames.start("variables", "health");
    renames.name = "hp";
    renames.confirm();
    history.undo();
    expect(lastToast(toasts)?.message).toBe("Variable hp renamed back to health");
  });

  it("shows no toast when no resource changed", () => {
    const { sheet, history, toasts } = setup();
    sheet.rename("Order");
    history.commit();
    history.undo();
    expect(toasts.toasts).toEqual([]);
  });

  it("opens the tab and highlights the resource from the toast", () => {
    const { colors, history, toasts, dialogs } = setup();
    colors.edit("red");
    colors.remove();
    history.undo();
    const toast = lastToast(toasts);
    toasts.runAction(toast?.id ?? -1);
    expect(dialogs.current).toEqual({ kind: "resources", tab: "colors", highlight: ["red"] });
    expect(toasts.toasts).toEqual([]);
  });

  it("highlights the moved color of an undone reorder", () => {
    const { colors, history, toasts, dialogs } = setup();
    colors.move("blue", 0);
    history.undo();
    toasts.runAction(lastToast(toasts)?.id ?? -1);
    expect(dialogs.current).toEqual({ kind: "resources", tab: "colors", highlight: ["blue"] });
  });

  it("highlights every changed color that still exists", () => {
    const { sheet, history, toasts, dialogs } = setup();
    sheet.removeColor("red");
    sheet.updateColor("blue", { key: "blue", light: "#000080" });
    history.commit();
    history.undo();
    toasts.runAction(lastToast(toasts)?.id ?? -1);
    expect(dialogs.current).toEqual({ kind: "resources", tab: "colors", highlight: ["blue", "red"] });
  });
});
