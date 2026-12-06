import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { useColorStore } from "@/stores/color-store";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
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

  it("names the moved element, the changed value and the removed page", () => {
    const { sheet, history, toasts } = setup();
    const configuration = useConfigurationStore();
    const pageId = sheet.pages[0]?.id ?? "";
    const element = useDesignStore().addElement("number", pageId, { x: 0, y: 0 });
    configuration.renameVariable(element?.id ?? "", "hp");
    configuration.resizeElement(element?.id ?? "", { x: 4, y: 0, w: element?.w ?? 1, h: element?.h ?? 1 });
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "Number hp moved back", tone: "neutral" });
    history.redo();
    expect(lastToast(toasts)?.message).toBe("Number hp moved again");

    useEditorStore().setValue(element?.id ?? "", 3);
    history.undo();
    expect(lastToast(toasts)?.message).toBe("Value of Number hp changed back");

    configuration.addPage();
    configuration.removePage(sheet.pages[1]?.id ?? "");
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "Page 2 restored", tone: "success" });
  });

  it("toasts a renamed page, settings and the sheet name", () => {
    const { sheet, history, toasts } = setup();
    const configuration = useConfigurationStore();
    configuration.renamePage(sheet.pages[0]?.id ?? "", "Front");
    history.undo();
    expect(lastToast(toasts)?.message).toBe("Page 1 renamed back to “Page 1”");
    configuration.setCellSize(10);
    history.undo();
    expect(lastToast(toasts)?.message).toBe("Cell size changed back");
    useEditorStore().renameSheet("Hero");
    history.undo();
    expect(lastToast(toasts)?.message).toBe("Sheet name changed back");
  });

  it("counts several elements and keeps one toast for every undo in a row", () => {
    const { sheet, history, toasts } = setup();
    const design = useDesignStore();
    const pageId = sheet.pages[0]?.id ?? "";
    design.addElement("text", pageId, { x: 0, y: 0 });
    design.addElement("text", pageId, { x: 0, y: 10 });
    design.setSelection(sheet.elements.map((element) => element.id));
    design.removeSelection();
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "2 elements restored", tone: "success" });
    history.undo();
    expect(lastToast(toasts)).toMatchObject({ message: "Text element removed", tone: "warning" });
    expect(toasts.toasts).toHaveLength(1);
  });

  it("opens the changed page in the Pages tab from the toast", () => {
    const { sheet, history, toasts, dialogs } = setup();
    const pageId = sheet.pages[0]?.id ?? "";
    useConfigurationStore().renamePage(pageId, "Front");
    history.undo();
    toasts.runAction(lastToast(toasts)?.id ?? -1);
    expect(dialogs.current).toEqual({ kind: "settings", tab: "pages", highlight: [pageId] });
  });

  it("opens the page settings from the toast of a page setting", () => {
    const { history, toasts, dialogs } = setup();
    useConfigurationStore().setCellSize(10);
    history.undo();
    toasts.runAction(lastToast(toasts)?.id ?? -1);
    expect(dialogs.current).toEqual({ kind: "settings", tab: "page", highlight: ["cellSize"] });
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
