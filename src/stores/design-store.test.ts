import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { useDesignStore } from "@/stores/design-store";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const design = useDesignStore();
  const pageId = sheet.pages[0]?.id ?? "";
  const add = (x: number, y: number) => {
    const element = sheet.addElement(pageId, "number", { x, y });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    return element;
  };
  return { sheet, design, pageId, add };
}

describe("design store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("selects, toggles and forgets removed elements", async () => {
    const { sheet, design, add } = setup();
    const first = add(0, 0);
    const second = add(5, 0);

    design.select(first.id);
    design.toggle(second.id);
    expect(design.selectedIds).toEqual([first.id, second.id]);
    design.toggle(first.id);
    expect(design.selectedIds).toEqual([second.id]);

    sheet.removeElements([second.id]);
    await nextTick();
    expect(design.selectedIds).toEqual([]);
  });

  it("previews a move and commits it once when the gesture ends", () => {
    const { sheet, design, pageId, add } = setup();
    const element = add(2, 2);
    design.select(element.id);

    design.startMove(pageId, { x: 0, y: 0 });
    design.updateGesture({ x: -5, y: 3 }, { x: 0, y: 0 });
    expect(design.rectOf(element)).toMatchObject({ x: 0, y: 5 });
    expect(sheet.findElement(element.id)).toMatchObject({ x: 2, y: 2 });

    design.finishGesture();
    expect(sheet.findElement(element.id)).toMatchObject({ x: 0, y: 5 });
    expect(design.gesture).toBeNull();
  });

  it("previews a resize and discards it when cancelled", () => {
    const { sheet, design, pageId, add } = setup();
    const element = add(2, 2);

    design.startResize(element.id, "se", pageId, { x: 0, y: 0 });
    design.updateGesture({ x: 2, y: 1 }, { x: 0, y: 0 });
    expect(design.rectOf(element)).toEqual({ x: 2, y: 2, w: 5, h: 3 });

    design.cancelGesture();
    expect(sheet.findElement(element.id)).toMatchObject({ w: 3, h: 2 });
  });

  it("places new elements at the first free spot of the visible area", () => {
    const { design, pageId, add } = setup();
    add(0, 0);
    const added = design.addElementInAreas("number", [{ pageId, area: { x: 0, y: 0, w: 10, h: 10 } }]);
    expect(added).toMatchObject({ x: 3, y: 0 });
    expect(design.selectedIds).toEqual([added?.id]);
  });

  it("duplicates the selection and selects the copies", () => {
    const { sheet, design, add } = setup();
    const element = add(0, 0);
    design.select(element.id);
    design.duplicateSelection();
    expect(sheet.elements).toHaveLength(2);
    expect(design.selectedIds).toEqual([sheet.elements[1]?.id]);
  });

  it("clears the selection when switching to fill mode", async () => {
    const { design, add } = setup();
    design.select(add(0, 0).id);
    useEditorStore().setMode("fill");
    await nextTick();
    expect(design.selectedIds).toEqual([]);
  });
});
