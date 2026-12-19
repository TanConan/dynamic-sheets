import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { BUILT_IN_STYLES } from "@/model/sheet-styles";
import { useDesignStore } from "@/stores/design-store";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useStyleStore } from "@/stores/style-store";

function setup() {
  const sheet = useSheetStore();
  const pageId = sheet.pages[0]?.id ?? "";
  const addText = (style: string) => {
    const element = sheet.addElement(pageId, "text", { x: 0, y: 0 });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    sheet.updateElement(element.id, { style });
    return element;
  };
  return { sheet, styles: useStyleStore(), history: useHistoryStore(), script: useScriptStore(), design: useDesignStore(), addText };
}

describe("style store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds a style with the first free key as one undo step", () => {
    const { sheet, styles, history } = setup();
    styles.add();
    expect(styles.key).toBe("style");
    styles.style = "{borderWidth: 1}";
    styles.save();
    expect(sheet.findStyle("style")).toEqual({ key: "style", style: "{borderWidth: 1}" });
    history.undo();
    expect(sheet.findStyle("style")).toBeUndefined();
  });

  it("renames the references of a renamed style, also inside other styles", () => {
    const { sheet, styles, history, addText } = setup();
    sheet.addStyle({ key: "framed", style: "{borderWidth: 1}" });
    sheet.addStyle({ key: "heading", style: "#style.framed + {fontSize: 14}" });
    const title = addText("#style.framed + {padding: 2}");
    history.commit();
    styles.edit("framed");
    styles.key = "boxed";
    styles.save();
    expect(sheet.findElement(title.id)?.style).toBe("#style.boxed + {padding: 2}");
    expect(sheet.findStyle("heading")?.style).toBe("#style.boxed + {fontSize: 14}");
    history.undo();
    expect(sheet.findStyle("framed")).toBeDefined();
  });

  it("reports the errors of the draft, cycles included, and leaves the sheet alone on cancel", () => {
    const { sheet, styles } = setup();
    sheet.addStyle({ key: "framed", style: "{borderWidth: 1}" });
    styles.edit("framed");
    styles.style = "#style.framed";
    expect(styles.errors).toMatchObject([{ code: "cycle" }]);
    styles.style = '{borderStyle: "wavy"}';
    expect(styles.errors).toMatchObject([{ code: "invalidStyleValue" }]);
    styles.cancel();
    expect(sheet.findStyle("framed")?.style).toBe("{borderWidth: 1}");
  });

  it("asks before removing a used style", () => {
    const { sheet, styles, addText } = setup();
    sheet.addStyle({ key: "framed", style: "{borderWidth: 1}" });
    addText("#style.framed");
    styles.edit("framed");
    styles.remove();
    expect(styles.confirmingRemoval).toBe(true);
    styles.confirmRemove();
    expect(sheet.findStyle("framed")).toBeUndefined();
  });

  it("toggles a named style on every selected element as one undo step", () => {
    const { sheet, history, design, addText } = setup();
    sheet.addStyle({ key: "framed", style: "{borderWidth: 1}" });
    const first = addText("{color: #color.red}");
    const second = addText("#style.framed");
    history.commit();
    design.setSelection([first.id, second.id]);
    expect(design.selectionHasNamedStyle("framed")).toBe(false);
    design.toggleSelectionNamedStyle("framed");
    expect([sheet.findElement(first.id)?.style, sheet.findElement(second.id)?.style]).toEqual(["#style.framed + {color: #color.red}", "#style.framed"]);
    expect(design.selectionHasNamedStyle("framed")).toBe(true);
    design.toggleSelectionNamedStyle("framed");
    expect([sheet.findElement(first.id)?.style, sheet.findElement(second.id)?.style]).toEqual(["{color: #color.red}", ""]);
    history.undo();
    history.undo();
    expect(sheet.findElement(first.id)?.style).toBe("{color: #color.red}");
    expect(sheet.findElement(second.id)?.style).toBe("#style.framed");
  });

  it("keeps the key of a built-in style and resets it to its default", () => {
    const { sheet, styles } = setup();
    styles.edit("h1");
    expect(styles.isBuiltIn).toBe(true);
    expect(styles.isDefault).toBe(true);
    styles.style = "{fontSize: 20}";
    styles.key = "renamed";
    expect(styles.isDefault).toBe(false);
    styles.save();
    expect(sheet.findStyle("h1")?.style).toBe("{fontSize: 20}");
    expect(sheet.findStyle("renamed")).toBeUndefined();
    styles.edit("h1");
    styles.resetToDefault();
    expect(styles.isDefault).toBe(true);
    styles.save();
    expect(sheet.findStyle("h1")?.style).toBe(BUILT_IN_STYLES.h1);
  });

  it("copies the styles, colors and other styles a copied element needs", () => {
    const { sheet, script, addText } = setup();
    sheet.addColor({ key: "teal", light: "#008080" });
    sheet.addStyle({ key: "framed", style: "{borderColor: #color.teal}" });
    sheet.addStyle({ key: "heading", style: "#style.framed + {fontSize: 14}" });
    sheet.addStyle({ key: "unused", style: "{}" });
    const title = addText("#style.heading");
    const copied = script.referencedResources([title.id]);
    expect(Object.keys(copied.styles ?? {}).toSorted()).toEqual(["framed", "heading"]);
    expect(Object.keys(copied.colors ?? {})).toEqual(["teal"]);
  });
});
