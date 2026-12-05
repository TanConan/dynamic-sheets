import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { createElement, createOption, type ChoiceElement } from "@/model/elements";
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

  it("moves the selection to the page under the pointer and puts it on top there", () => {
    const { sheet, design, pageId, add } = setup();
    const element = add(2, 2);
    const second = sheet.addPage();
    const resident = sheet.addElement(second.id, "number", { x: 20, y: 20 });
    sheet.setValue(element.id, 7);
    design.select(element.id);

    design.startMove(pageId, { x: 0, y: 0 });
    design.updateGesture({ x: 3, y: -1 }, { x: 0, y: 0 }, second.id);
    expect(design.elementsShownOn(sheet.pages[0] ?? second)).toEqual([]);
    expect(design.elementsShownOn(second).map((shown) => shown.id)).toEqual([resident?.id, element.id]);
    expect(design.layerOf(element)).toBeGreaterThan(resident?.z ?? 0);

    design.finishGesture();
    expect(sheet.findPageOfElement(element.id)?.id).toBe(second.id);
    expect(sheet.findElement(element.id)).toMatchObject({ x: 5, y: 1 });
    expect(sheet.findElement(element.id)?.z).toBeGreaterThan(resident?.z ?? 0);
    expect(sheet.values[element.id]).toBe(7);
  });

  it("keeps the elements on their page when the pointer returns to it", () => {
    const { sheet, design, pageId, add } = setup();
    const element = add(2, 2);
    const second = sheet.addPage();
    design.select(element.id);

    design.startMove(pageId, { x: 0, y: 0 });
    design.updateGesture({ x: 0, y: 0 }, { x: 0, y: 0 }, second.id);
    design.updateGesture({ x: 1, y: 0 }, { x: 0, y: 0 }, pageId);
    design.finishGesture();
    expect(sheet.findPageOfElement(element.id)?.id).toBe(pageId);
    expect(sheet.findElement(element.id)).toMatchObject({ x: 3, y: 2 });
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

  it("pastes into the most visible page, at the copied position when it is in view", () => {
    const { sheet, design, pageId } = setup();
    const second = sheet.addPage();
    const copied = { elements: [createElement("checkbox", { x: 20, y: 30 })], values: {}, resources: {} };
    const areas = [
      { pageId, area: { x: 0, y: 50, w: 42, h: 9 } },
      { pageId: second.id, area: { x: 0, y: 0, w: 42, h: 40 } },
    ];

    design.paste(copied, { kind: "view", areas });
    expect(design.selectedElements).toMatchObject([{ x: 20, y: 30 }]);
    expect(sheet.findPageOfElement(design.selectedIds[0] ?? "")?.id).toBe(second.id);

    design.paste(copied, { kind: "view", areas: [{ pageId, area: { x: 5, y: 2, w: 10, h: 10 } }] });
    expect(design.selectedElements).toMatchObject([{ x: 5, y: 2 }]);

    design.paste(copied, { kind: "cell", pageId, position: { x: 1, y: 1 } });
    expect(design.selectedElements).toMatchObject([{ x: 1, y: 1 }]);
  });

  it("gives pasted elements names that no variable uses yet", () => {
    const { sheet, design, pageId } = setup();
    const textarea = sheet.addElement(pageId, "textarea", { x: 0, y: 0 });
    sheet.setValue(textarea?.id ?? "", "@{amount = 1}");

    design.paste({ elements: [{ ...createElement("number", { x: 0, y: 20 }), name: "amount" }], values: {}, resources: {} }, { kind: "view", areas: [] });
    expect(design.selectedElements).toMatchObject([{ name: "amount_2" }]);
  });

  it("clears the selection when switching to fill mode", async () => {
    const { design, add } = setup();
    design.select(add(0, 0).id);
    useEditorStore().setMode("fill");
    await nextTick();
    expect(design.selectedIds).toEqual([]);
  });

  it("renames a variable together with its references", () => {
    const { sheet, design, pageId, add } = setup();
    const strength = add(0, 0);
    sheet.updateElement(strength.id, { name: "strength" });
    const text = sheet.addElement(pageId, "text", { x: 0, y: 5 });
    const notes = sheet.addElement(pageId, "textarea", { x: 0, y: 10 });
    sheet.updateElement(text?.id ?? "", { content: "${strength * 2}" });
    sheet.setValue(notes?.id ?? "", "@{bonus = strength + 1}");

    design.renameVariable(strength.id, "power");

    expect(sheet.findElement(strength.id)).toMatchObject({ name: "power" });
    expect(sheet.findElement(text?.id ?? "")).toMatchObject({ content: "${power * 2}" });
    expect(sheet.values[notes?.id ?? ""]).toBe("@{bonus = power + 1}");
  });

  it("does not apply invalid or taken names", () => {
    const { sheet, design, add } = setup();
    const first = add(0, 0);
    const second = add(5, 0);
    const before = sheet.findElement(first.id);

    for (const name of ["", "1st", "max", second.name]) {
      design.renameVariable(first.id, name);
    }

    expect(sheet.findElement(first.id)).toEqual(before);
    expect(design.nameProblem(first, second.name)).toMatchObject({ code: "duplicateDeclaration" });
    expect(design.nameProblem(first, "")).toBe("required");
  });

  it("keeps references of a name that is declared twice", () => {
    const { sheet, design, pageId, add } = setup();
    const first = add(0, 0);
    const second = add(5, 0);
    sheet.updateElement(second.id, { name: first.name });
    const text = sheet.addElement(pageId, "text", { x: 0, y: 5 });
    sheet.updateElement(text?.id ?? "", { content: `\${${first.name}}` });
    const content = sheet.findElement(text?.id ?? "");

    design.renameVariable(second.id, "other");

    expect(sheet.findElement(second.id)).toMatchObject({ name: "other" });
    expect(sheet.findElement(text?.id ?? "")).toEqual(content);
  });

  it("renames an option key in the stored value and in comparisons", () => {
    const { sheet, design, pageId } = setup();
    const size = sheet.addElement(pageId, "choice", { x: 0, y: 0 });
    const text = sheet.addElement(pageId, "text", { x: 0, y: 5 });
    if (size === undefined || text === undefined) {
      throw new Error("Elements were not added");
    }
    const large = createOption("large", "Large");
    sheet.updateElement(size.id, { name: "size", options: [createOption("small", "Small"), large] });
    sheet.updateElement(text.id, { content: '${size == "large" ? 2 : 1}' });
    sheet.setValue(size.id, "large");

    design.renameOptionKey(size.id, large.id, "small");
    design.renameOptionKey(size.id, large.id, "");
    expect((sheet.findElement(size.id) as ChoiceElement).options.map((option) => option.key)).toEqual(["small", "large"]);

    design.renameOptionKey(size.id, large.id, "big");
    expect((sheet.findElement(size.id) as ChoiceElement).options.map((option) => option.key)).toEqual(["small", "big"]);
    expect(sheet.values[size.id]).toBe("big");
    expect(sheet.findElement(text.id)).toMatchObject({ content: '${size == "big" ? 2 : 1}' });
  });
});
