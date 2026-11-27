import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const A4_WIDTH_IN_PIXELS = (210 * 96) / 25.4;

describe("editor store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("fits the page into narrow viewports but never zooms in beyond 100% on its own", () => {
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS / 2);
    expect(editor.zoom).toBeCloseTo(0.5);
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 3);
    expect(editor.zoom).toBe(1);
  });

  it("steps through zoom levels and returns to fit width", () => {
    const editor = useEditorStore();
    editor.setViewportWidth(A4_WIDTH_IN_PIXELS * 0.6);
    editor.zoomIn();
    expect(editor.zoom).toBe(0.67);
    editor.zoomOut();
    expect(editor.zoom).toBe(0.5);
    expect(editor.isFitWidth).toBe(false);
    editor.fitWidth();
    expect(editor.zoom).toBeCloseTo(0.6);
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

  it("edits textareas through drafts that are saved or discarded", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const notes = sheet.addElement(sheet.pages[0]?.id ?? "", "textarea", { x: 0, y: 0 });
    if (notes === undefined) {
      throw new Error("Element was not added");
    }
    sheet.setValue(notes.id, "Items: @{items = 1}");

    editor.startEditing(notes);
    expect(editor.isEditing(notes.id)).toBe(true);
    expect(editor.draftOf(notes.id)).toBe("Items: @{items = 1}");

    editor.updateDraft(notes.id, "Items: @{items = 2}");
    expect(editor.isDirty(notes.id)).toBe(true);
    editor.finishEditingIfUnchanged(notes.id);
    expect(editor.isEditing(notes.id)).toBe(true);

    editor.discardEditing(notes.id);
    expect(sheet.values[notes.id]).toBe("Items: @{items = 1}");

    editor.startEditing(notes);
    editor.updateDraft(notes.id, "Items: @{items = 3}");
    editor.saveEditing(notes.id);
    expect(editor.isEditing(notes.id)).toBe(false);
    expect(sheet.values[notes.id]).toBe("Items: @{items = 3}");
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
    expect(editor.isFitWidth).toBe(true);
  });

  it("tracks which of several drafts the Save and Discard actions apply to", () => {
    const sheet = useSheetStore();
    const editor = useEditorStore();
    const pageId = sheet.pages[0]?.id ?? "";
    const first = sheet.addElement(pageId, "textarea", { x: 0, y: 0 });
    const second = sheet.addElement(pageId, "textarea", { x: 0, y: 10 });
    if (first === undefined || second === undefined) {
      throw new Error("Elements were not added");
    }

    editor.startEditing(first);
    editor.updateDraft(first.id, "changed");
    editor.startEditing(second);
    expect(editor.activeEditingId).toBe(second.id);

    editor.activateEditing(first.id);
    expect(editor.activeEditingId).toBe(first.id);

    editor.saveEditing(first.id);
    expect(editor.activeEditingId).toBe(second.id);
    editor.discardEditing(second.id);
    expect(editor.activeEditingId).toBeNull();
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
    expect(editor.zoom).toBeCloseTo(1.2);
    editor.finishEditingIfUnchanged(notes.id);
    expect(editor.isFitWidth).toBe(true);
    expect(editor.zoom).toBeCloseTo(0.4);
  });
});
