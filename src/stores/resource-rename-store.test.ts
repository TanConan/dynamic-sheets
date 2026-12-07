import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import type { ElementOfType, ElementType, SheetElement } from "@/model/elements";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useResourceRenameStore } from "@/stores/resource-rename-store";

function setup() {
  const sheet = useSheetStore();
  const renames = useResourceRenameStore();
  const pageId = sheet.pages[0]?.id ?? "";

  function add<Type extends ElementType>(type: Type, changes: Partial<ElementOfType<Type>> = {}) {
    const element = sheet.addElement(pageId, type, { x: changes.x ?? 0, y: changes.y ?? 0 });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    const configured = { ...element, ...changes } as SheetElement;
    sheet.replaceElement(configured);
    return configured;
  }

  function rename(from: string, to: string) {
    renames.start("variables", from);
    renames.name = to;
    renames.confirm();
  }

  return { sheet, renames, add, rename };
}

describe("resource rename store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("renames an input element and every use of it", () => {
    const { sheet, add, rename } = setup();
    const level = add("number", { name: "level", y: 0 });
    const text = add("text", { content: "Level ${level}, next ${level + 1}", y: 2 });
    const bar = add("number", { name: "hp", max: "level * 4", y: 4 });
    const notes = add("textarea", { name: "notes", y: 6 });
    sheet.setValue(notes.id, "@{bonus = level / 2}");

    rename("level", "rank");

    expect(sheet.findElement(level.id)).toMatchObject({ name: "rank" });
    expect(sheet.findElement(text.id)).toMatchObject({ content: "Level ${rank}, next ${rank + 1}" });
    expect(sheet.findElement(bar.id)).toMatchObject({ max: "rank * 4" });
    expect(sheet.values[notes.id]).toBe("@{bonus = rank / 2}");
  });

  it("renames a declaration in a textarea together with its uses", () => {
    const { sheet, add, rename } = setup();
    const notes = add("textarea", { name: "notes", y: 0 });
    const text = add("text", { content: "${gold} gold", y: 2 });
    sheet.setValue(notes.id, "Gold: @{gold = 5}, twice: ${gold * 2}");

    rename("gold", "coins");

    expect(sheet.values[notes.id]).toBe("Gold: @{coins = 5}, twice: ${coins * 2}");
    expect(sheet.findElement(text.id)).toMatchObject({ content: "${coins} gold" });
  });

  it("checks the new name", () => {
    const { renames, add } = setup();
    add("number", { name: "level", y: 0 });
    add("number", { name: "hp", y: 2 });
    add("text", { content: "${gld}", y: 4 });

    expect(renames.nameProblem("variables", "level", "level")).toBeUndefined();
    expect(renames.nameProblem("variables", "level", "")).toBe("required");
    expect(renames.nameProblem("variables", "level", "2nd")).toMatchObject({ code: "invalidName" });
    expect(renames.nameProblem("variables", "level", "max")).toMatchObject({ code: "reservedName" });
    expect(renames.nameProblem("variables", "level", "hp")).toBe("taken");
    expect(renames.nameProblem("variables", "level", "gld")).toBeUndefined();
  });

  it("lets an unknown variable take the name of a declared one, so typos can be fixed", () => {
    const { sheet, renames, add, rename } = setup();
    add("number", { name: "gold", y: 0 });
    const text = add("text", { content: "${gld + gold}", y: 2 });

    expect(renames.nameProblem("variables", "gld", "gold")).toBeUndefined();
    rename("gld", "gold");

    expect(sheet.findElement(text.id)).toMatchObject({ content: "${gold + gold}" });
  });

  it("makes every rename an undo step of its own", () => {
    const { sheet, add, rename } = setup();
    const history = useHistoryStore();
    const level = add("number", { name: "level", y: 0 });
    const text = add("text", { content: "${level}", y: 2 });
    history.commit();

    rename("level", "rank");
    expect(history.hasUncommittedChanges()).toBe(false);

    history.undo();
    expect(sheet.findElement(level.id)).toMatchObject({ name: "level" });
    expect(sheet.findElement(text.id)).toMatchObject({ content: "${level}" });
  });

  it("changes nothing when the new name has a problem or the dialog is cancelled", () => {
    const { sheet, renames, add } = setup();
    add("number", { name: "level", y: 0 });
    add("number", { name: "hp", y: 2 });
    const text = add("text", { content: "${level}", y: 4 });

    renames.start("variables", "level");
    renames.name = "hp";
    renames.confirm();
    expect(renames.renaming).toEqual({ tab: "variables", from: "level" });
    expect(sheet.findElement(text.id)).toMatchObject({ content: "${level}" });

    renames.name = "rank";
    renames.cancel();
    renames.confirm();
    expect(renames.renaming).toBeNull();
    expect(sheet.findElement(text.id)).toMatchObject({ content: "${level}" });
  });

  it("renames the references of an unknown color, also to an existing color", () => {
    const { sheet, renames, add } = setup();
    const text = add("text", { content: "${#color.crimsn} ${#color.blue}", style: "{color: #color.crimsn}", y: 0 });

    expect(renames.nameProblem("colors", "crimsn", "true")).toBeUndefined();
    expect(renames.nameProblem("colors", "crimsn", "2nd")).toMatchObject({ code: "invalidName" });
    renames.start("colors", "crimsn");
    renames.name = "red";
    renames.confirm();

    expect(sheet.findElement(text.id)).toMatchObject({ content: "${#color.red} ${#color.blue}", style: "{color: #color.red}" });
  });

  it("renames the references of an unknown icon, also to a built-in icon", () => {
    const { sheet, renames, add } = setup();
    const text = add("text", { content: "${#icon.hart} ${#icon.sword}", y: 0 });

    renames.start("icons", "hart");
    renames.name = "heart";
    renames.confirm();

    expect(sheet.findElement(text.id)).toMatchObject({ content: "${#icon.heart} ${#icon.sword}" });
  });
});
