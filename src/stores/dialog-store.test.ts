import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { useConfigurationStore } from "@/stores/configuration-store";
import { useDesignStore } from "@/stores/design-store";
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

  it("closes an element or settings dialog without asking and keeps its changes", () => {
    const { sheet, dialogs, element } = setup();
    const configuration = useConfigurationStore();
    dialogs.open({ kind: "settings" });
    configuration.setCellSize(10);
    dialogs.requestClose();
    expect(dialogs.current).toBeNull();

    dialogs.open({ kind: "element", elementId: element.id });
    configuration.updateElement(element.id, { name: "quantity" });
    dialogs.requestClose();
    expect(dialogs.current).toBeNull();

    expect(sheet.sheet.layout.grid.cellSize).toBe(10);
    expect(sheet.findElement(element.id)).toMatchObject({ name: "quantity" });
  });

  it("closes the element dialog when its element is removed", async () => {
    const { dialogs, element } = setup();
    dialogs.open({ kind: "element", elementId: element.id });
    useDesignStore().removeElements([element.id]);
    await nextTick();
    expect(dialogs.current).toBeNull();
  });

  it("reverts the paste without asking when the paste dialog is closed", () => {
    const { sheet, dialogs, pageId } = setup();
    sheet.addElement(pageId, "text", { x: 5, y: 5 });
    dialogs.open({ kind: "paste-resources" });
    dialogs.requestClose();
    expect(dialogs.current).toBeNull();
    expect(sheet.elements).toHaveLength(1);
  });
});
