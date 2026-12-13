import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import type { ButtonElement, ElementOfType, ElementType, SheetElement } from "@/model/elements";
import { useFunctionStore } from "@/stores/function-store";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const functions = useFunctionStore();
  const history = useHistoryStore();
  const pageId = sheet.pages[0]?.id ?? "";

  function add<Type extends ElementType>(type: Type, changes: Partial<ElementOfType<Type>> = {}) {
    const element = sheet.addElement(pageId, type, { x: 0, y: 0 });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    const configured = { ...element, ...changes } as SheetElement;
    sheet.replaceElement(configured);
    return configured;
  }

  add("number", { name: "health" });
  add("number", { name: "arrows" });
  sheet.addFunction({
    name: "hit",
    description: "",
    params: [
      { name: "target", ref: true },
      { name: "amount", ref: false },
    ],
    body: "target -= amount",
  });
  sheet.addFunction({ name: "volley", description: "", params: [], body: "hit(@arrows, 2)\nhit(@health, 1)" });
  const button = add("button", { label: "Hit", function: "hit", arguments: { target: "health", amount: "3" } });
  history.commit();

  const buttonOf = () => sheet.findElement(button.id) as ButtonElement;
  return { sheet, functions, history, add, buttonOf };
}

describe("function store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds a function with the first free name", () => {
    const { sheet, functions } = setup();
    functions.add();
    expect(functions.name).toBe("function_1");
    functions.body = "@health = 1";
    functions.save();
    expect(sheet.findFunction("function_1")?.body).toBe("@health = 1");
  });

  it("renames a function in buttons and calls", () => {
    const { sheet, functions, history, buttonOf } = setup();
    functions.edit("hit");
    functions.name = "strike";
    functions.save();

    expect(buttonOf().function).toBe("strike");
    expect(sheet.findFunction("volley")?.body).toBe("strike(@arrows, 2)\nstrike(@health, 1)");
    history.undo();
    expect(buttonOf().function).toBe("hit");
  });

  it("follows renamed, removed and moved parameters", () => {
    const { sheet, functions, buttonOf } = setup();
    functions.edit("hit");
    const [target, amount] = functions.params;
    functions.setParameterName(target?.id ?? "", "victim");
    functions.moveParameter(amount?.id ?? "", 0);
    functions.save();

    expect(sheet.findFunction("hit")).toMatchObject({
      params: [
        { name: "amount", ref: false },
        { name: "victim", ref: true },
      ],
      body: "victim -= amount",
    });
    expect(buttonOf().arguments).toEqual({ victim: "health", amount: "3" });
    expect(sheet.findFunction("volley")?.body).toBe("hit(2, @arrows)\nhit(1, @health)");

    functions.edit("hit");
    functions.removeParameter(functions.params[0]?.id ?? "");
    functions.save();
    expect(buttonOf().arguments).toEqual({ victim: "health" });
    expect(sheet.findFunction("volley")?.body).toBe("hit(@arrows)\nhit(@health)");
  });

  it("reports parameter problems and blocks saving", () => {
    const { functions } = setup();
    functions.edit("hit");
    functions.addParameter();
    const added = functions.params.at(-1);
    functions.setParameterName(added?.id ?? "", "target");
    expect(functions.parameterProblems.get(added?.id ?? "")).toBe("duplicate");
    expect(functions.canSave).toBe(false);
    functions.setParameterName(added?.id ?? "", "if");
    expect(functions.parameterProblems.get(added?.id ?? "")).toMatchObject({ code: "reservedName" });
  });

  it("shows errors of the draft body and still saves it", () => {
    const { sheet, functions } = setup();
    functions.edit("hit");
    functions.body = "target -= amount\n@mana = 1";
    expect(functions.errors.map((error) => error.code)).toEqual(["unknownVariable"]);
    expect(functions.canSave).toBe(true);
    functions.save();
    expect(
      useScriptStore()
        .functionErrorsOf("hit")
        .map((error) => error.code),
    ).toEqual(["unknownVariable"]);
    expect(sheet.findFunction("hit")?.body).toContain("@mana");
  });

  it("renames sheet variables in bodies and button arguments", () => {
    const { sheet, buttonOf } = setup();
    sheet.renameVariable("health", "hp");
    expect(sheet.findFunction("volley")?.body).toBe("hit(@arrows, 2)\nhit(@hp, 1)");
    expect(buttonOf().arguments).toEqual({ target: "hp", amount: "3" });
  });

  it("lists the buttons and calls as uses of a function", () => {
    const { functions } = setup();
    expect(functions.usesOf("hit").map((use) => use.kind)).toEqual(["element", "function", "function"]);
  });

  it("copies the functions of a button and the functions and resources they use", () => {
    const { sheet, buttonOf } = setup();
    sheet.addFunction({ name: "paint", description: "", params: [], body: "volley()\n@arrows = 1" });
    sheet.addFunction({ name: "unused", description: "", params: [], body: "" });
    sheet.replaceElement({ ...buttonOf(), function: "paint", arguments: {} });

    const resources = useScriptStore().referencedResources([buttonOf().id]);
    expect(Object.keys(resources.functions ?? {}).toSorted()).toEqual(["hit", "paint", "volley"]);
  });

  it("lists unknown functions of buttons and calls", () => {
    const { sheet } = setup();
    sheet.addFunction({ name: "combo", description: "", params: [], body: "fireball()" });
    expect(useScriptStore().unknownFunctions.map((entry) => entry.key)).toEqual(["fireball"]);
  });
});
