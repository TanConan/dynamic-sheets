import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const showElements = vi.hoisted(() => vi.fn());

vi.mock("@/composables/use-locate", () => ({
  useLocate: () => ({ showElements, showSheetName: vi.fn() }),
}));

import type { ElementOfType, ElementType, SheetElement } from "@/model/elements";
import type { SheetFunction } from "@/model/sheet-functions";
import { referenceValue } from "@/script";
import { useButtonStore } from "@/stores/button-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

const takeDamage: SheetFunction = {
  name: "take_damage",
  description: "",
  params: [
    { name: "target", ref: true },
    { name: "amount", ref: false },
  ],
  body: "target -= amount\nif (target <= 0) {\n  target = 0\n  @down = true\n}",
};

function setup() {
  const sheet = useSheetStore();
  const script = useScriptStore();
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

  const notes = add("textarea");
  sheet.setValue(notes.id, "HP: @{health = 12}, down @{down = false;}, max @{max_health = health * 2}");
  sheet.addFunction(takeDamage);
  history.commit();
  return { sheet, script, history, add, notes };
}

describe("buttons and functions", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("rewrites the literal of a fixed declaration and commits one step with the label", () => {
    const { sheet, script, history, add, notes } = setup();
    const button = add("button", { label: "Take ${3} damage", function: "take_damage", arguments: { target: "health", amount: "3" } });
    const buttons = useButtonStore();

    expect(script.isDisabled(button.id)).toBe(false);
    buttons.press(button.id);
    expect(sheet.values[notes.id]).toBe("HP: @{health = 9}, down @{down = false;}, max @{max_health = health * 2}");
    expect(history.canUndo).toBe(true);

    buttons.press(button.id);
    buttons.press(button.id);
    buttons.press(button.id);
    expect(sheet.values[notes.id]).toBe("HP: @{health = 0}, down @{down = true;}, max @{max_health = health * 2}");

    history.undo();
    expect(sheet.values[notes.id]).toBe("HP: @{health = 3}, down @{down = false;}, max @{max_health = health * 2}");
    expect(buttons.labelOf(button.id)).toEqual(["Take 3 damage"]);
  });

  it("names the button in the undo toast", () => {
    const { history, add } = setup();
    const button = add("button", { label: "Take ${3} damage", function: "take_damage", arguments: { target: "health", amount: "3" } });
    history.commit();
    useButtonStore().press(button.id);

    history.undo();
    expect(useToastStore().toasts.at(-1)?.message).toBe("Take 3 damage undone");
    history.redo();
    expect(useToastStore().toasts.at(-1)?.message).toBe("Take 3 damage redone");
  });

  it("shows the button instead of the changes it made", () => {
    const { history, add } = setup();
    const button = add("button", { label: "Take ${3} damage", function: "take_damage", arguments: { target: "health", amount: "3" } });
    history.commit();
    useButtonStore().press(button.id);

    history.undo();
    useToastStore().toasts.at(-1)?.action?.run();
    expect(showElements).toHaveBeenCalledWith([button.id], "fill");
  });

  it("keeps icons of the label in the undo toast and the confirmation", () => {
    const { history, add } = setup();
    const button = add("button", {
      label: "${#icon.heart} Heal ${4}",
      function: "take_damage",
      arguments: { target: "health", amount: "-4" },
      confirmation: "Heal ${#icon.heart}?",
    });
    const buttons = useButtonStore();
    const heart = referenceValue("icon", "heart");
    history.commit();

    expect(buttons.labelOf(button.id)).toEqual([heart, " Heal 4"]);
    expect(buttons.confirmationOf(button.id)).toEqual(["Heal ", heart, "?"]);
    buttons.press(button.id);
    buttons.confirm(button.id);
    history.undo();
    expect(useToastStore().toasts.at(-1)?.message).toEqual([heart, " Heal 4 undone"]);
  });

  it("names a button without a label by its function", () => {
    const { add } = setup();
    const button = add("button", { label: "  ", function: "take_damage" });

    expect(useButtonStore().labelOf(button.id)).toEqual(["take_damage"]);
  });

  it("writes element values and sees derived values right away", () => {
    const { sheet, add } = setup();
    const arrows = add("number", { name: "arrows" });
    const total = add("number", { name: "total" });
    sheet.addFunction({ name: "restock", description: "", params: [], body: "@arrows = 5\n@total = @arrows * 2" });
    const button = add("button", { label: "Restock", function: "restock" });

    useButtonStore().press(button.id);
    expect(sheet.values[arrows.id]).toBe(5);
    expect(sheet.values[total.id]).toBe(10);
  });

  it("changes nothing on a runtime error, shakes the button and names the line", () => {
    const { sheet, add, notes } = setup();
    sheet.addFunction({ name: "split", description: "", params: [{ name: "parts", ref: false }], body: "@health = 1\n@health = @health / parts" });
    const button = add("button", { label: "Split", function: "split", arguments: { parts: "0" } });
    const buttons = useButtonStore();
    const before = sheet.values[notes.id];

    buttons.press(button.id);
    expect(sheet.values[notes.id]).toBe(before);
    expect(buttons.shake).toEqual({ elementId: button.id, count: 1 });
    expect(useToastStore().toasts.at(-1)?.message).toContain("split, line 2");
  });

  it("asks first when the button has a confirmation", () => {
    const { sheet, add, notes } = setup();
    const button = add("button", {
      label: "Hit",
      function: "take_damage",
      arguments: { target: "health", amount: "1" },
      confirmation: "Really?",
    });
    const buttons = useButtonStore();
    const dialogs = useDialogStore();

    buttons.press(button.id);
    expect(dialogs.current).toEqual({ kind: "button-confirmation", elementId: button.id });
    expect(String(sheet.values[notes.id])).toContain("health = 12");

    buttons.confirm(button.id);
    expect(dialogs.current).toBeNull();
    expect(String(sheet.values[notes.id])).toContain("health = 11");
  });

  it("treats a confirmation that renders as empty text as not set", () => {
    const { sheet, add, notes } = setup();
    const button = add("button", { label: "Hit", function: "take_damage", arguments: { target: "health", amount: "1" }, confirmation: '${""}' });

    useButtonStore().press(button.id);
    expect(useDialogStore().current).toBeNull();
    expect(String(sheet.values[notes.id])).toContain("health = 11");
  });

  it("disables a button with problems and lists them", () => {
    const { script, add } = setup();
    const empty = add("button", { label: "Button" });
    const missing = add("button", { label: "Hit", function: "take_damage", arguments: { target: "health" } });
    const computed = add("button", { label: "Hit", function: "take_damage", arguments: { target: "max_health", amount: "1" } });
    const unknown = add("button", { label: "Hit", function: "fireball" });

    expect(script.isDisabled(empty.id)).toBe(true);
    expect(script.errorsOf(empty.id).map((error) => error.code)).toEqual(["functionRequired"]);
    expect(script.errorsOf(missing.id).map((error) => error.code)).toEqual(["missingArgument"]);
    expect(script.errorsOf(computed.id).map((error) => error.code)).toEqual(["notAssignable"]);
    expect(script.errorsOf(unknown.id).map((error) => error.code)).toEqual(["unknownFunction"]);
  });

  it("disables a button whose function has errors", () => {
    const { sheet, script, add } = setup();
    sheet.addFunction({ name: "broken", description: "", params: [], body: "@mana = 3" });
    const button = add("button", { label: "Cast", function: "broken" });

    expect(script.isDisabled(button.id)).toBe(true);
    expect(script.errorsOf(button.id).map((error) => error.code)).toEqual(["functionHasErrors"]);
  });

  it("knows which sheet variables are assignable", () => {
    const { script, add } = setup();
    add("number", { name: "arrows" });
    add("textarea", { name: "story" });

    expect(script.isAssignable("health")).toBe(true);
    expect(script.isAssignable("down")).toBe(true);
    expect(script.isAssignable("arrows")).toBe(true);
    expect(script.isAssignable("max_health")).toBe(false);
    expect(script.isAssignable("story")).toBe(false);
  });
});

describe("Enabled when", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("disables a control while its condition is false and keeps it enabled on an error", () => {
    const { sheet, script, add } = setup();
    const unlocked = add("checkbox", { name: "unlocked" });
    const arrows = add("number", { name: "arrows", enabledWhen: "unlocked" });
    const broken = add("number", { name: "bolts", enabledWhen: "missing_name" });
    const textarea = add("textarea", { enabledWhen: "!unlocked" });

    expect(script.isDisabled(arrows.id)).toBe(true);
    expect(script.isDisabled(textarea.id)).toBe(false);
    expect(script.isDisabled(broken.id)).toBe(false);
    expect(script.errorsOf(broken.id).map((error) => error.code)).toContain("unknownVariable");

    sheet.setValue(unlocked.id, true);
    expect(script.isDisabled(arrows.id)).toBe(false);
    expect(script.isDisabled(textarea.id)).toBe(true);
  });

  it("lets functions write a disabled value", () => {
    const { sheet, add } = setup();
    const arrows = add("number", { name: "arrows", enabledWhen: "false" });
    sheet.addFunction({ name: "restock", description: "", params: [], body: "@arrows = 7" });
    const button = add("button", { label: "Restock", function: "restock" });

    useButtonStore().press(button.id);
    expect(sheet.values[arrows.id]).toBe(7);
  });
});
