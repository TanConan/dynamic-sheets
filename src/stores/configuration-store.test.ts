import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { createOption, type ChoiceElement } from "@/model/elements";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useDesignStore } from "@/stores/design-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const configuration = useConfigurationStore();
  const history = useHistoryStore();
  const pageId = sheet.pages[0]?.id ?? "";
  const add = (x: number, y: number) => {
    const element = sheet.addElement(pageId, "number", { x, y });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    return element;
  };
  return { sheet, configuration, history, pageId, add };
}

describe("configuration store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("records every change as a step of its own", () => {
    const { sheet, configuration, history, add } = setup();
    const element = add(0, 0);
    history.commit();

    configuration.updateElement(element.id, { min: "1" });
    configuration.updateElement(element.id, { stepButtons: true });
    configuration.setCellSize(10);

    history.undo();
    expect(sheet.sheet.layout.grid.cellSize).toBe(5);
    history.undo();
    expect(sheet.findElement(element.id)).toMatchObject({ min: "1", stepButtons: false });
    history.undo();
    expect(sheet.findElement(element.id)).toMatchObject({ min: "0" });
  });

  it("joins repeated changes of one field, like typing, into one step", () => {
    const { sheet, configuration, history, add, pageId } = setup();
    const element = add(0, 0);
    const pageName = sheet.pages[0]?.name;
    history.commit();

    const originalMax = element.max;
    for (const max of ["1", "12", "120"]) {
      configuration.updateElement(element.id, { max });
    }
    for (const x of [1, 12]) {
      configuration.resizeElement(element.id, { x, y: 0, w: element.w, h: element.h });
    }
    for (const name of ["F", "Fr", "Front"]) {
      configuration.renamePage(pageId, name);
    }

    expect(sheet.findElement(element.id)).toMatchObject({ max: "120", x: 12 });
    history.undo();
    expect(sheet.pages[0]?.name).toBe(pageName);
    history.undo();
    expect(sheet.findElement(element.id)).toMatchObject({ x: 0 });
    history.undo();
    expect(sheet.findElement(element.id)).toMatchObject({ max: originalMax });
  });

  it("removes a page as a step of its own, so closing the dialog keeps it removed", () => {
    const { sheet, configuration, history } = setup();
    configuration.addPage();
    const added = sheet.pages[1];
    configuration.removePage(added?.id ?? "");
    expect(history.hasUncommittedChanges()).toBe(false);
    expect(sheet.pages).toHaveLength(1);

    history.undo();
    expect(sheet.pages).toHaveLength(2);
  });

  it("records adding an element as a step of its own", () => {
    const { sheet, history, pageId } = setup();
    useDesignStore().addElement("text", pageId, { x: 0, y: 0 });
    expect(history.hasUncommittedChanges()).toBe(false);
    history.undo();
    expect(sheet.elements).toHaveLength(0);
  });

  it("renames a variable together with its references", () => {
    const { sheet, configuration, pageId, add } = setup();
    const strength = add(0, 0);
    sheet.updateElement(strength.id, { name: "strength" });
    const text = sheet.addElement(pageId, "text", { x: 0, y: 5 });
    const notes = sheet.addElement(pageId, "textarea", { x: 0, y: 10 });
    sheet.updateElement(text?.id ?? "", { content: "${strength * 2}" });
    sheet.setValue(notes?.id ?? "", "@{bonus = strength + 1}");

    configuration.renameVariable(strength.id, "power");

    expect(sheet.findElement(strength.id)).toMatchObject({ name: "power" });
    expect(sheet.findElement(text?.id ?? "")).toMatchObject({ content: "${power * 2}" });
    expect(sheet.values[notes?.id ?? ""]).toBe("@{bonus = power + 1}");
  });

  it("does not apply invalid or taken names", () => {
    const { sheet, configuration, add } = setup();
    const first = add(0, 0);
    const second = add(5, 0);
    const before = sheet.findElement(first.id);

    for (const name of ["", "1st", "max", second.name]) {
      configuration.renameVariable(first.id, name);
    }

    expect(sheet.findElement(first.id)).toEqual(before);
    expect(configuration.nameProblem(first, second.name)).toBe("taken");
    expect(configuration.nameProblem(first, "")).toBe("required");
  });

  it("keeps references of a name that is declared twice", () => {
    const { sheet, configuration, pageId, add } = setup();
    const first = add(0, 0);
    const second = add(5, 0);
    sheet.updateElement(second.id, { name: first.name });
    const text = sheet.addElement(pageId, "text", { x: 0, y: 5 });
    sheet.updateElement(text?.id ?? "", { content: `\${${first.name}}` });
    const content = sheet.findElement(text?.id ?? "");

    configuration.renameVariable(second.id, "other");

    expect(sheet.findElement(second.id)).toMatchObject({ name: "other" });
    expect(sheet.findElement(text?.id ?? "")).toEqual(content);
  });

  it("renames an option key in the stored value and in comparisons", () => {
    const { sheet, configuration, pageId } = setup();
    const size = sheet.addElement(pageId, "choice", { x: 0, y: 0 });
    const text = sheet.addElement(pageId, "text", { x: 0, y: 5 });
    if (size === undefined || text === undefined) {
      throw new Error("Elements were not added");
    }
    const large = createOption("large", "Large");
    sheet.updateElement(size.id, { name: "size", options: [createOption("small", "Small"), large] });
    sheet.updateElement(text.id, { content: '${size == "large" ? 2 : 1}' });
    sheet.setValue(size.id, "large");

    configuration.renameOptionKey(size.id, large.id, "small");
    configuration.renameOptionKey(size.id, large.id, "");
    expect((sheet.findElement(size.id) as ChoiceElement).options.map((option) => option.key)).toEqual(["small", "large"]);

    configuration.renameOptionKey(size.id, large.id, "big");
    expect((sheet.findElement(size.id) as ChoiceElement).options.map((option) => option.key)).toEqual(["small", "big"]);
    expect(sheet.values[size.id]).toBe("big");
    expect(sheet.findElement(text.id)).toMatchObject({ content: '${size == "big" ? 2 : 1}' });
  });
});
