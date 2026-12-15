import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { useEditorStore } from "@/stores/editor-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

const A4_WIDTH_IN_PIXELS = (210 * 96) / 25.4;

describe("editor store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("shows 100% as the page fitted into narrow viewports and as actual size on wide ones", () => {
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS / 2);
    expect(editor.zoom).toBe(1);
    expect(editor.renderedZoom).toBeCloseTo(0.5);
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 3);
    expect(editor.zoom).toBe(1);
    expect(editor.renderedZoom).toBe(1);
  });

  it("scales relative to the fitted page", () => {
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 0.6);
    editor.zoomIn();
    expect(editor.zoom).toBe(1.1);
    expect(editor.renderedZoom).toBeCloseTo(0.66);
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 0.5);
    expect(editor.renderedZoom).toBeCloseTo(0.55);
  });

  it("steps through zoom levels, resets to 100% and fits the width", () => {
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 2);
    editor.zoomOut();
    expect(editor.zoom).toBe(0.9);
    editor.resetZoom();
    expect(editor.zoom).toBe(1);
    editor.fitWidth();
    expect(editor.zoom).toBeCloseTo(2);
    expect(editor.renderedZoom).toBeCloseTo(2);
  });

  it("opens every sheet at 100%", async () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    editor.setZoom(2);
    sheet.reset();
    await nextTick();
    expect(editor.zoom).toBe(1);
  });

  it("clamps zoom to the supported range", () => {
    const editor = useEditorStore();
    editor.setZoom(10);
    expect(editor.zoom).toBe(4);
    editor.zoomIn();
    expect(editor.zoom).toBe(4);
    editor.setZoom(0.01);
    expect(editor.zoom).toBe(0.25);
  });

  it("previews the edited text on the sheet and commits it as one step when editing ends", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const history = useHistoryStore();
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }
    sheet.setValue(notes.id, "Items: @{items = 1}");
    history.commit();
    const committed = history.committed;

    editor.startEditing(notes);
    expect(editor.isEditing(notes.id)).toBe(true);

    editor.updateDraft("Items: @{items = 2");
    editor.updateDraft("Items: @{items = 2}");
    expect(sheet.values[notes.id]).toBe("Items: @{items = 2}");
    expect(history.committed).toBe(committed);

    editor.finishEditing();
    expect(editor.isEditing(notes.id)).toBe(false);
    expect(sheet.values[notes.id]).toBe("Items: @{items = 2}");
    expect(history.committed).not.toBe(committed);
    history.undo();
    expect(sheet.values[notes.id]).toBe("Items: @{items = 1}");
  });

  it("applies the current draft when another textarea starts editing", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const pageId = sheet.pages[0]?.id ?? "";
    const first = sheet.addElement(pageId, "textarea", { x: 0, y: 0 });
    const second = sheet.addElement(pageId, "textarea", { x: 0, y: 10 });
    if (first === undefined || second === undefined) {
      throw new Error("Elements were not added");
    }

    editor.startEditing(first);
    editor.updateDraft("changed");
    editor.startEditing(second);

    expect(sheet.values[first.id]).toBe("changed");
    expect(editor.isEditing(first.id)).toBe(false);
    expect(editor.isEditing(second.id)).toBe(true);
  });

  it("does not store anything when the text did not change", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }
    editor.startEditing(notes);
    editor.finishEditing();
    expect(sheet.values).toEqual({});
  });

  it("does not zoom while editing text that is already readable", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 2);
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }
    editor.startEditing(notes);
    expect(editor.zoom).toBe(1);
  });

  it("zooms in while editing small text and restores the zoom afterwards", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 0.4);
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }

    editor.startEditing(notes);
    expect(editor.renderedZoom).toBeCloseTo(1.2);
    editor.finishEditing();
    expect(editor.zoom).toBe(1);
    expect(editor.renderedZoom).toBeCloseTo(0.4);
  });

  it("applies the draft when the mode switches", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }

    editor.startEditing(notes);
    editor.updateDraft("Total");
    editor.setMode("design");

    expect(sheet.values).toEqual({ [notes.id]: "Total" });
    expect(editor.isEditing(notes.id)).toBe(false);
  });

  it("remembers where the caret should be placed", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }

    editor.startEditing(notes, 4);
    expect(editor.caretOf(notes.id)).toBe(4);
    editor.finishEditing();
    expect(editor.caretOf(notes.id)).toBeUndefined();
  });

  it("shows previewed values right away and records them as one step when they are set", async () => {
    const sheet = useSheetStore();
    const history = useHistoryStore();
    const editor = useEditorStore();
    const bar = sheet.addElement(sheet.pages[0]?.id ?? "", "number", { x: 0, y: 0 });
    await nextTick();
    history.commit();

    editor.previewValue(bar?.id ?? "", 3);
    editor.previewValue(bar?.id ?? "", 5);
    expect(sheet.values[bar?.id ?? ""]).toBe(5);
    expect(history.hasUncommittedChanges()).toBe(true);
    editor.setValue(bar?.id ?? "", 6);
    expect(history.hasUncommittedChanges()).toBe(false);

    history.undo();
    expect(sheet.values[bar?.id ?? ""]).toBeUndefined();
    expect(sheet.elements).toHaveLength(1);
  });

  it("discards previewed values", async () => {
    const sheet = useSheetStore();
    const history = useHistoryStore();
    const editor = useEditorStore();
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    await nextTick();
    sheet.setValue(notes?.id ?? "", 'HP @{hp = 7; display: "progress"}');
    history.commit();

    editor.previewInValue(notes?.id ?? "", { start: 10, end: 11 }, 12);
    expect(sheet.values[notes?.id ?? ""]).toBe('HP @{hp = 12; display: "progress"}');
    editor.discardPreview();
    expect(sheet.values[notes?.id ?? ""]).toBe('HP @{hp = 7; display: "progress"}');
  });
});
