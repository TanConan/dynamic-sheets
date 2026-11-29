import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { createSheet } from "@/model/sheet";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { MAX_HISTORY_STEPS, useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const history = useHistoryStore();
  const pageId = sheet.pages[0]?.id ?? "";
  return { sheet, history, pageId };
}

describe("history store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("undoes and redoes committed changes step by step", () => {
    const { sheet, history } = setup();
    sheet.rename("First");
    history.commit();
    sheet.rename("Second");
    history.commit();

    history.undo();
    expect(sheet.sheet.name).toBe("First");
    history.undo();
    expect(sheet.sheet.name).toBe("");
    expect(history.canUndo).toBe(false);

    history.redo();
    history.redo();
    expect(sheet.sheet.name).toBe("Second");
    expect(history.canRedo).toBe(false);
  });

  it("records everything changed before a commit as one step", async () => {
    const { sheet, history, pageId } = setup();
    const element = sheet.addElement(pageId, "number", { x: 0, y: 0 });
    await nextTick();
    sheet.setValue(element?.id ?? "", 3);
    history.commit();

    history.undo();
    expect(sheet.elements).toHaveLength(0);
    expect(sheet.values).toEqual({});
  });

  it("records nothing for a commit without changes", () => {
    const { history } = setup();
    history.commit();
    expect(history.canUndo).toBe(false);
  });

  it("keeps the redo steps after an undo", async () => {
    const { sheet, history } = setup();
    sheet.rename("Changed");
    history.commit();
    history.undo();
    await nextTick();
    history.commit();
    expect(history.canRedo).toBe(true);
  });

  it("drops the redo steps on a new step", () => {
    const { sheet, history } = setup();
    sheet.rename("First");
    history.commit();
    history.undo();
    sheet.rename("Other");
    history.commit();
    expect(history.canRedo).toBe(false);
  });

  it("commits an uncommitted change before undoing", () => {
    const { sheet, history } = setup();
    sheet.rename("Changed");
    history.undo();
    expect(sheet.sheet.name).toBe("");
    history.redo();
    expect(sheet.sheet.name).toBe("Changed");
  });

  it("finishes the textarea editor as one step, also before undoing", () => {
    const { sheet, history, pageId } = setup();
    const editor = useEditorStore();
    const textarea = sheet.addElement(pageId, "textarea", { x: 0, y: 0 });
    if (textarea === undefined) {
      throw new Error("Element was not added");
    }
    history.commit();
    editor.startEditing(textarea);
    editor.updateDraft("Draft");

    history.undo();
    expect(sheet.values[textarea.id]).toBeUndefined();
    expect(editor.isEditing(textarea.id)).toBe(false);
    history.redo();
    expect(sheet.values[textarea.id]).toBe("Draft");
  });

  it("records each finished design action as a step", () => {
    const { sheet, history, pageId } = setup();
    const design = useDesignStore();
    const element = design.addElement("number", pageId, { x: 0, y: 0 });
    history.commit();

    design.startMove(pageId, { x: 0, y: 0 });
    design.updateGesture({ x: 2, y: 0 }, { x: 0, y: 0 });
    design.finishGesture();
    design.duplicateSelection();

    history.undo();
    expect(sheet.elements).toHaveLength(1);
    history.undo();
    expect(sheet.findElement(element?.id ?? "")).toMatchObject({ x: 0, y: 0 });
  });

  it("records each fill action as a step", () => {
    const { sheet, history, pageId } = setup();
    const editor = useEditorStore();
    const check = sheet.addElement(pageId, "checkbox", { x: 0, y: 0 });
    history.commit();

    editor.setValue(check?.id ?? "", true);
    editor.renameSheet("Character");

    history.undo();
    expect(sheet.sheet.name).toBe("");
    expect(sheet.values[check?.id ?? ""]).toBe(true);
    history.undo();
    expect(sheet.values[check?.id ?? ""]).toBeUndefined();
  });

  it("keeps a limited number of steps", () => {
    const { sheet, history } = setup();
    for (let step = 1; step <= MAX_HISTORY_STEPS + 5; step++) {
      sheet.rename(`Step ${step}`);
      history.commit();
    }
    let undone = 0;
    while (history.canUndo) {
      history.undo();
      undone++;
    }
    expect(undone).toBe(MAX_HISTORY_STEPS);
    expect(sheet.sheet.name).toBe("Step 5");
  });

  it("starts over when another sheet is loaded", async () => {
    const { sheet, history } = setup();
    sheet.rename("Changed");
    history.commit();
    sheet.load(createSheet("Page 1"));
    await nextTick();
    expect(history.canUndo).toBe(false);
  });

  it("records an editing dialog session that ends with Done as one step", () => {
    const { sheet, history, pageId } = setup();
    const dialogs = useDialogStore();
    const before = sheet.snapshot();
    const element = sheet.addElement(pageId, "number", { x: 0, y: 0 });
    dialogs.open({ kind: "element", elementId: element?.id ?? "" }, before);
    sheet.updateElement(element?.id ?? "", { name: "amount" });
    sheet.updateElement(element?.id ?? "", { name: "total" });
    expect(history.canUndo).toBe(false);

    dialogs.done();
    history.undo();
    expect(sheet.elements).toHaveLength(0);
    expect(history.canUndo).toBe(false);
  });

  it("records nothing for a discarded dialog session", () => {
    const { sheet, history } = setup();
    const dialogs = useDialogStore();
    dialogs.open({ kind: "sheet-settings" });
    sheet.setCellSize(10);
    dialogs.discardChanges();
    expect(history.canUndo).toBe(false);
  });
});
