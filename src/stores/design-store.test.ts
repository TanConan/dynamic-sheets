import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { createElement } from "@/model/elements";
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
    const copied = { elements: [createElement("checkbox", { x: 20, y: 30 })], values: {}, groups: [], resources: {}, files: {} };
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

    design.paste(
      { elements: [{ ...createElement("number", { x: 0, y: 20 }), name: "amount" }], values: {}, groups: [], resources: {}, files: {} },
      { kind: "view", areas: [] },
    );
    expect(design.selectedElements).toMatchObject([{ name: "amount_2" }]);
  });

  it("clears the selection when switching to fill mode", async () => {
    const { design, add } = setup();
    design.select(add(0, 0).id);
    useEditorStore().setMode("fill");
    await nextTick();
    expect(design.selectedIds).toEqual([]);
  });

  it("selects whole groups first and single elements of a selected group second", () => {
    const { sheet, design, add } = setup();
    const [a, b, c] = [add(0, 0), add(5, 0), add(10, 0)];
    sheet.groupElements([a.id, b.id]);

    design.pick(a.id);
    expect(design.selectedIds).toEqual([a.id, b.id]);
    expect(design.selectedGroupId).toBe(a.group);

    design.collapseTo(b.id);
    expect(design.selectedIds).toEqual([b.id]);
    expect(design.enclosingGroupId).toBe(a.group);

    design.pick(a.id);
    expect(design.selectedIds).toEqual([a.id]);

    design.toggle(c.id);
    design.toggle(b.id);
    expect(design.selectedIds).toEqual([a.id, c.id, b.id]);
    design.toggle(a.id);
    expect(design.selectedIds).toEqual([c.id]);
  });

  it("groups and ungroups the selection as one undo step each", () => {
    const { sheet, design, pageId, add } = setup();
    const [a, b] = [add(0, 0), add(5, 0)];
    const other = sheet.addPage();
    const elsewhere = sheet.addElement(other.id, "number", { x: 0, y: 0 });

    design.setSelection([a.id]);
    expect(design.canGroup).toBe(false);
    design.setSelection([a.id, elsewhere?.id ?? ""]);
    expect(design.canGroup).toBe(false);

    design.setSelection([a.id, b.id]);
    design.groupSelection();
    const groupId = sheet.findElement(a.id)?.group;
    expect(groupId).not.toBeNull();
    expect(sheet.findElement(b.id)?.group).toBe(groupId);
    expect(design.canGroup).toBe(false);

    design.ungroupSelection();
    expect(sheet.findElement(a.id)?.group).toBeNull();
    expect(sheet.findElement(b.id)?.group).toBeNull();
    expect(pageId).toBeTruthy();
  });

  it("offers only named groups on the same page or without elements", () => {
    const { sheet, design, add } = setup();
    const [a, b] = [add(0, 0), add(5, 0)];
    const other = sheet.addPage();
    const elsewhere = sheet.addElement(other.id, "number", { x: 0, y: 0 });
    sheet.addGroup({ id: "here", key: "here", visibleWhen: "" });
    sheet.addGroup({ id: "there", key: "there", visibleWhen: "" });
    sheet.addGroup({ id: "empty", key: "empty", visibleWhen: "" });
    sheet.setElementGroup([a.id], "here");
    sheet.setElementGroup([elsewhere?.id ?? ""], "there");

    expect(design.groupsOfferedFor([b.id]).map((group) => group.key)).toEqual(["here", "empty"]);
    design.addToGroup([b.id], "there");
    expect(sheet.findElement(b.id)?.group).toBeNull();
    design.addToGroup([b.id], "here");
    expect(sheet.findElement(b.id)?.group).toBe("here");
  });

  it("drops hidden elements from the selection when hidden elements are no longer shown", async () => {
    const { sheet, design, add } = setup();
    const [shown, hidden] = [add(0, 0), add(5, 0)];
    sheet.updateElement(hidden.id, { visibleWhen: "false" });
    useEditorStore().setMode("design");
    await nextTick();

    expect(design.isShown(hidden.id)).toBe(false);
    design.setShowHidden(true);
    expect(design.isShown(hidden.id)).toBe(true);
    design.setSelection([shown.id, hidden.id]);
    design.setShowHidden(false);
    await nextTick();
    expect(design.selectedIds).toEqual([shown.id]);
  });
});

describe("design store lines", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  function addLine() {
    const sheet = useSheetStore();
    const design = useDesignStore();
    const pageId = sheet.pages[0]?.id ?? "";
    const line = design.addElement("shape", pageId, { x: 2, y: 2 }, "line");
    if (line?.type !== "shape") {
      throw new Error("Line was not added");
    }
    return { sheet, design, pageId, line };
  }

  it("adds a shape of the chosen kind in its own size", () => {
    const { line } = addLine();
    expect(line).toMatchObject({
      display: "line",
      w: 8,
      h: 1,
      points: [
        [0, 1],
        [16, 1],
      ],
    });
  });

  it("fits the box to the default line when switching back to a line", () => {
    const { sheet, line } = addLine();
    sheet.setLinePoints(line.id, [
      [4, 4],
      [12, 14],
      [20, 6],
    ]);
    expect(sheet.findElement(line.id)).toMatchObject({ x: 2, y: 2, w: 8, h: 5 });
    sheet.setShapeDisplay(line.id, "rectangle");
    sheet.setShapeDisplay(line.id, "line");
    expect(sheet.findElement(line.id)).toMatchObject({
      x: 2,
      y: 4,
      w: 8,
      h: 1,
      points: [
        [0, 1],
        [16, 1],
      ],
    });
  });

  it("previews a dragged point, fits the box and commits it as one step", () => {
    const { sheet, design, pageId, line } = addLine();
    design.startPointDrag(line.id, 1, false, pageId, { x: 10, y: 3 });
    design.updateGesture({ x: 0, y: 0 }, { x: 6, y: 6.2 });
    expect(design.lineOf(line).rect).toEqual({ x: 2, y: 2, w: 4, h: 4 });
    expect(sheet.findElement(line.id)).toMatchObject({ w: 8, h: 1 });
    design.finishGesture();
    expect(sheet.findElement(line.id)).toMatchObject({
      x: 2,
      y: 2,
      w: 4,
      h: 4,
      points: [
        [0, 1],
        [8, 8],
      ],
    });
  });

  it("inserts a dragged point between two others", () => {
    const { sheet, design, pageId, line } = addLine();
    design.startPointDrag(line.id, 1, true, pageId, { x: 6, y: 2.5 });
    design.updateGesture({ x: 0, y: 0 }, { x: 6, y: 0 });
    design.finishGesture();
    expect(sheet.findElement(line.id)).toMatchObject({
      y: 0,
      h: 3,
      points: [
        [0, 5],
        [8, 0],
        [16, 5],
      ],
    });
  });

  it("moves a point by half a cell with the keyboard and never removes the last two points", () => {
    const { sheet, design, line } = addLine();
    design.moveLinePoint(line.id, 0, { x: 0, y: 1 });
    expect(sheet.findElement(line.id)).toMatchObject({
      points: [
        [0, 2],
        [16, 1],
      ],
    });
    design.removeLinePoint(line.id, 0);
    expect((sheet.findElement(line.id) as typeof line).points).toHaveLength(2);
  });

  it("scales the points of a resized line", () => {
    const { sheet, line } = addLine();
    sheet.resizeElement(line.id, { x: 2, y: 2, w: 4, h: 1 });
    expect(sheet.findElement(line.id)).toMatchObject({
      w: 4,
      h: 1,
      points: [
        [0, 1],
        [8, 1],
      ],
    });
  });
});
