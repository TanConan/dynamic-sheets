import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { useDialogStore } from "@/stores/dialog-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const dialogs = useDialogStore();
  const pageId = sheet.pages[0]?.id ?? "";
  const element = sheet.addElement(pageId, "number", { x: 0, y: 0 });
  if (element === undefined) {
    throw new Error("Element was not added");
  }
  useHistoryStore().commit();
  return { sheet, dialogs, pageId, element };
}

describe("dialog store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("closes without asking when nothing changed", () => {
    const { dialogs, element } = setup();
    dialogs.open({ kind: "element", elementId: element.id });
    dialogs.requestClose();
    expect(dialogs.current).toBeNull();
    expect(dialogs.confirmingDiscard).toBe(false);
  });

  it("keeps the changes when done", () => {
    const { sheet, dialogs, element } = setup();
    dialogs.open({ kind: "element", elementId: element.id });
    sheet.updateElement(element.id, { name: "quantity" });
    dialogs.done();
    expect(dialogs.current).toBeNull();
    expect(sheet.findElement(element.id)).toMatchObject({ name: "quantity" });
  });

  it("asks before closing with changes and restores the sheet on discard", () => {
    const { sheet, dialogs, element } = setup();
    dialogs.open({ kind: "sheet-settings" });
    sheet.setCellSize(10);
    sheet.updateElement(element.id, { name: "quantity" });

    dialogs.requestClose();
    expect(dialogs.confirmingDiscard).toBe(true);
    expect(dialogs.current).toEqual({ kind: "sheet-settings" });

    dialogs.keepEditing();
    expect(dialogs.confirmingDiscard).toBe(false);

    dialogs.requestClose();
    dialogs.discardChanges();
    expect(dialogs.current).toBeNull();
    expect(sheet.sheet.layout.grid.cellSize).toBe(5);
    expect(sheet.findElement(element.id)).toMatchObject({ name: "number_1" });
  });

  it("removes a newly added element when its dialog is discarded", async () => {
    const { sheet, dialogs, pageId } = setup();
    const added = sheet.addElement(pageId, "text", { x: 5, y: 5 });
    dialogs.open({ kind: "element", elementId: added?.id ?? "" });

    dialogs.requestClose();
    expect(dialogs.confirmingDiscard).toBe(true);
    dialogs.discardChanges();
    await nextTick();

    expect(sheet.elements).toHaveLength(1);
    expect(dialogs.current).toBeNull();
  });

  it("closes the resources dialog without asking when nothing changed in it", () => {
    const { dialogs } = setup();
    dialogs.open({ kind: "resources" });
    dialogs.requestClose();
    expect(dialogs.current).toBeNull();
    expect(dialogs.confirmingDiscard).toBe(false);
  });

  it("never asks before closing the resources dialog, whose changes are steps of their own", () => {
    const { sheet, dialogs, element } = setup();
    dialogs.open({ kind: "resources", tab: "colors", highlight: ["red"] });
    sheet.setValue(element.id, 3);
    dialogs.requestClose();
    expect(dialogs.confirmingDiscard).toBe(false);
    expect(dialogs.current).toBeNull();
    expect(sheet.values[element.id]).toBe(3);
  });

  it("reverts the paste without asking when the paste dialog is closed", () => {
    const { sheet, dialogs, pageId } = setup();
    sheet.addElement(pageId, "text", { x: 5, y: 5 });
    dialogs.open({ kind: "paste-resources" });
    dialogs.requestClose();
    expect(dialogs.confirmingDiscard).toBe(false);
    expect(dialogs.current).toBeNull();
    expect(sheet.elements).toHaveLength(1);
  });
});
