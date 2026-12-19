import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { createOption, type ElementOfType, type ElementType, type SheetElement } from "@/model/elements";
import type { RenderedPart } from "@/script";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const script = useScriptStore();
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

  return { sheet, script, add };
}

function text(parts: RenderedPart[]) {
  return parts.map((part) => (part.kind === "error" ? `<${part.error.code}>` : part.text)).join("");
}

describe("script store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("renders text elements with values from input elements", () => {
    const { sheet, script, add } = setup();
    const quantity = add("number", { name: "quantity" });
    const discount = add("checkbox", { name: "has_discount" });
    const total = add("text", { content: "Total: ${has_discount ? quantity * 9 : quantity * 10}" });

    expect(text(script.contentOf(total.id))).toBe("Total: 0");

    sheet.setValue(quantity.id, 3);
    expect(text(script.contentOf(total.id))).toBe("Total: 30");

    sheet.setValue(discount.id, true);
    expect(text(script.contentOf(total.id))).toBe("Total: 27");
  });

  it("evaluates the source of an image element to an image", () => {
    const { sheet, script, add } = setup();
    sheet.addImages([{ key: "map", source: { kind: "link", url: "https://example.com/map.png" }, description: "" }]);
    const choice = add("checkbox", { name: "detailed" });
    const image = add("image", { source: "detailed ? #image.map : #image.sketch" });
    const empty = add("image");

    expect(script.imageOf(image.id)).toMatchObject({ ok: false, error: { code: "unknownResource" } });
    sheet.setValue(choice.id, true);
    expect(script.imageOf(image.id)).toEqual({ ok: true, value: { tab: "image", key: "map" } });
    expect(script.imageOf(empty.id)).toBeUndefined();

    sheet.updateElement(image.id, { source: "detailed" });
    expect(script.fieldErrorsOf(image.id).source).toMatchObject([{ code: "expectedType", params: { expected: "image", actual: "boolean" } }]);
    expect(script.errorsOf(image.id)).toHaveLength(1);
    expect(script.usesOf("detailed")).toMatchObject([{ elementId: image.id, field: "source" }]);
  });

  it("uses textarea declarations and exposes the rendered textarea as a variable", () => {
    const { sheet, script, add } = setup();
    const notes = add("textarea", { name: "notes" });
    const summary = add("text", { content: "${notes} / ${items * 2}" });
    sheet.setValue(notes.id, "Items: @{items = 4}");

    expect(text(script.contentOf(notes.id))).toBe("Items: 4");
    expect(text(script.contentOf(summary.id))).toBe("Items: 4 / 8");
  });

  it("does not allow declarations outside of textareas", () => {
    const { script, add } = setup();
    const label = add("label", { content: "@{x = 1}" });
    expect(text(script.contentOf(label.id))).toBe("<declarationNotAllowed>");
  });

  it("uses the minimum as value of an untouched number and evaluates ranges", () => {
    const { sheet, script, add } = setup();
    const limit = add("number", { name: "limit", min: "5", max: "50" });
    const amount = add("number", { name: "amount", min: "1", max: "${limit}", step: "2" });

    expect(script.valueOf(limit.id)).toBe(5);
    expect(script.numberSettingsOf(amount.id)).toEqual({ ok: true, value: { range: { min: 1, max: 5, step: 2 }, segments: 0 } });

    sheet.setValue(limit.id, 30);
    expect(script.numberSettingsOf(amount.id)).toEqual({ ok: true, value: { range: { min: 1, max: 30, step: 2 }, segments: 0 } });
  });

  it("evaluates segments only for progress bars", () => {
    const { script, add } = setup();
    const dropdown = add("number", { name: "dropdown", segments: "-1" });
    const bar = add("number", { name: "bar", display: "progress", segments: "dropdown + 5" });
    const broken = add("number", { name: "broken", display: "progress", segments: "-1" });

    expect(script.numberSettingsOf(dropdown.id)).toMatchObject({ ok: true, value: { segments: 0 } });
    expect(script.errorsOf(dropdown.id)).toEqual([]);
    expect(script.numberSettingsOf(bar.id)).toMatchObject({ ok: true, value: { segments: 5 } });
    expect(script.numberSettingsOf(broken.id)).toMatchObject({ ok: false, error: { code: "segmentsNegative" } });
    expect(script.fieldErrorsOf(broken.id).segments).toMatchObject([{ code: "segmentsNegative" }]);
    expect(script.errorsOf(broken.id)).toMatchObject([{ code: "segmentsNegative" }]);
    expect(script.valueOf(broken.id)).toBe(0);
  });

  it("reports invalid number ranges", () => {
    const { script, add } = setup();
    const inverted = add("number", { name: "inverted", min: "10", max: "1" });
    const textual = add("number", { name: "textual", max: '"many"' });

    expect(script.numberSettingsOf(inverted.id)).toMatchObject({ ok: false, error: { code: "maxBelowMin", params: { min: "10" } } });
    expect(script.numberSettingsOf(textual.id)).toMatchObject({ ok: false, error: { code: "expectedType", params: { expected: "number", actual: "string" } } });
  });

  it("falls back to the first option when the stored key no longer exists", () => {
    const { sheet, script, add } = setup();
    const size = add("choice", {
      name: "size",
      options: [createOption("small", "Small"), createOption("large", "Large (${2 * 2} kg)")],
    });
    const summary = add("text", { content: '${size == "large" ? "heavy" : "light"}' });

    expect(script.valueOf(size.id)).toBe("small");
    expect(script.optionLabelsOf(size.id).map(text)).toEqual(["Small", "Large (4 kg)"]);

    sheet.setValue(size.id, "large");
    expect(text(script.contentOf(summary.id))).toBe("heavy");

    sheet.setValue(size.id, "removed");
    expect(script.valueOf(size.id)).toBe("small");
  });

  it("collects errors per element without duplicates", () => {
    const { sheet, script, add } = setup();
    const first = add("checkbox", { name: "flag" });
    const second = add("checkbox", { name: "flag" });
    const notes = add("textarea", { name: "notes" });
    sheet.setValue(notes.id, "${missing}");

    expect(script.errorsOf(first.id).map((error) => error.code)).toEqual(["duplicateDeclaration"]);
    expect(script.errorsOf(second.id).map((error) => error.code)).toEqual(["duplicateDeclaration"]);
    expect(script.errorsOf(notes.id).map((error) => error.code)).toEqual(["unknownVariable"]);
  });

  it("lists all variables with their origin", () => {
    const { sheet, script, add } = setup();
    const notes = add("textarea");
    sheet.setValue(notes.id, "@{items = 2}");

    expect(script.variables.map((variable) => [variable.name, variable.definitions[0]?.origin.kind])).toEqual([["items", "declaration"]]);
    expect(script.variables[0]?.definitions[0]?.origin).toMatchObject({ kind: "declaration", span: { start: 2, end: 7 }, valueSpan: { start: 10, end: 11 } });
  });

  it("reports errors per field of an element", () => {
    const { sheet, script, add } = setup();
    const amount = add("number", { name: "amount", min: "unknown", max: "5", step: "0" });
    const total = add("text");
    const choice = add("choice", { name: "choice" });
    sheet.updateElement(total.id, { content: "Sum: ${amount +}" });
    sheet.updateElement(choice.id, {
      options: [createOption("a", "A"), createOption("b", "${missing}")],
    });

    expect(script.fieldErrorsOf(amount.id)).toMatchObject({
      min: [{ code: "unknownVariable" }],
      max: [],
      step: [{ code: "stepNotPositive" }],
    });
    sheet.updateElement(amount.id, { min: "10", step: "1" });
    expect(script.fieldErrorsOf(amount.id)).toMatchObject({ min: [], max: [{ code: "maxBelowMin" }], step: [] });
    expect(script.fieldErrorsOf(total.id).content.map((error) => error.code)).toEqual(["unexpectedEnd"]);
    expect(script.fieldErrorsOf(choice.id).optionLabels.map((errors) => errors.map((error) => error.code))).toEqual([[], ["unknownVariable"]]);
  });

  it("maps every field error of an element to its field", () => {
    const { sheet, script, add } = setup();
    const amount = add("number", { name: "amount", min: "unknown", style: "{colour: #color.red}" });
    const choice = add("choice", { name: "choice" });
    const options = [createOption("a", "A"), createOption("b", "${missing}")];
    sheet.updateElement(choice.id, { options });

    const fields = (elementId: string) => script.problemsOf(elementId).map(({ field }) => field);
    expect(fields(amount.id)).toEqual(["min", "style"]);
    expect(fields(choice.id)).toEqual([`option:${options[1]?.id}`]);
    expect(script.errorsOf(amount.id)).toHaveLength(2);
  });

  it("keeps the same error in different fields apart, but reports a declaration error of a field only once", () => {
    const { sheet, script, add } = setup();
    const amount = add("number", { name: "amount", min: "w", visibleWhen: "w" });
    const notes = add("textarea", { name: "notes" });
    sheet.setValue(notes.id, "@{total = w}");

    expect(script.problemsOf(amount.id).map(({ error, field }) => [error.code, field])).toEqual([
      ["unknownVariable", "min"],
      ["unknownVariable", "visibleWhen"],
    ]);
    expect(script.problemsOf(notes.id).map(({ error }) => error.code)).toEqual(["unknownVariable"]);
  });

  it("lists the keys of inline selections, also when their options come from a variable", () => {
    const { sheet, script, add } = setup();
    const notes = add("textarea");
    sheet.setValue(notes.id, '@{sizes = {s: "Small", m: "Medium"}} @{size = "m"; display: "segment", options: sizes} @{color = "red"; options: {red, blue}}');

    expect(script.choiceKeysOf("size")).toEqual(["s", "m"]);
    expect(script.choiceKeysOf("color")).toEqual(["red", "blue"]);
    expect(script.choiceKeysOf("sizes")).toEqual([]);
    const choice = add("choice", { name: "mood", options: [createOption("calm", "Calm"), createOption("angry", "Angry")] });
    expect(script.choiceKeysOf("mood")).toEqual(["calm", "angry"]);
    sheet.updateElement(choice.id, { name: "" });
    expect(script.choiceKeysOf("mood")).toEqual([]);
    expect(script.contentOf(notes.id).find((part) => part.kind === "value" && part.control?.kind === "choice")).toMatchObject({
      control: {
        name: "size",
        display: "segment",
        choices: [
          { key: "s", label: "Small" },
          { key: "m", label: "Medium" },
        ],
      },
    });
  });

  describe("uses of variables", () => {
    it("lists every occurrence with its field, position and expression, in reading order", () => {
      const { sheet, script, add } = setup();
      const level = add("number", { name: "level", x: 0, y: 0 });
      const bonus = add("number", { name: "bonus", x: 10, y: 10, min: "${level}", max: "level * 2", step: "1" });
      const size = add("choice", { name: "size", x: 10, y: 0, options: [createOption("s", "Small (${level})")] });
      const notes = add("textarea", { x: 0, y: 5 });
      sheet.setValue(notes.id, "@{dmg = level} @{rolls = 1; max: level + 1}");

      expect(script.usesOf("level")).toEqual([
        {
          kind: "element",
          target: "level",
          elementId: size.id,
          field: `option:${size.type === "choice" ? size.options[0]?.id : ""}`,
          span: { start: 9, end: 14 },
          expression: "level",
          expressionStart: 9,
        },
        { kind: "element", target: "level", elementId: notes.id, field: "content", span: { start: 8, end: 13 }, expression: "level", expressionStart: 8 },
        {
          kind: "element",
          target: "level",
          elementId: notes.id,
          field: "content",
          span: { start: 33, end: 38 },
          expression: "level + 1",
          expressionStart: 33,
          controlOption: { control: "rolls", option: "max" },
        },
        { kind: "element", target: "level", elementId: bonus.id, field: "min", span: { start: 2, end: 7 }, expression: "level", expressionStart: 2 },
        { kind: "element", target: "level", elementId: bonus.id, field: "max", span: { start: 0, end: 5 }, expression: "level * 2", expressionStart: 0 },
      ]);
      expect(script.usesOf("bonus")).toEqual([]);
      expect(level.id).not.toBe(bonus.id);
    });

    it("counts segments only while the number is shown as a progress bar", () => {
      const { sheet, script, add } = setup();
      const bar = add("number", { name: "bar", segments: "parts" });
      expect(script.usesOf("parts")).toEqual([]);
      sheet.updateElement(bar.id, { display: "progress" });
      expect(script.usesOf("parts").map((use) => use.kind === "element" && use.field)).toEqual(["segments"]);
    });

    it("lists declared variables sorted by name, with their sources and uses, and the unknown ones apart", () => {
      const { sheet, script, add } = setup();
      const strength = add("number", { name: "strength" });
      const notes = add("textarea");
      sheet.setValue(notes.id, "@{damage = strength + strenght + #color.red}");

      const entries = script.variableEntries;
      expect(entries.map((entry) => entry.name)).toEqual(["damage", "strength"]);
      expect(entries[0]).toMatchObject({ origin: { kind: "declaration", elementId: notes.id }, uses: [] });
      expect(entries[1]).toMatchObject({ origin: { kind: "element", elementId: strength.id }, uses: [{ elementId: notes.id, span: { start: 11, end: 19 } }] });
      expect(script.unknownVariables).toMatchObject([{ key: "strenght", error: { code: "unknownVariable" }, uses: [{ elementId: notes.id }] }]);
    });
  });

  describe("element style and color references", () => {
    it("evaluates the element style over its defaults and reports its errors on the Style field", () => {
      const { sheet, script, add } = setup();
      const amount = add("number", { name: "amount", style: "{fontSize: 14, color: #color.red}" });
      const frame = {
        borderWidth: 0.5,
        borderStyle: "solid",
        borderColor: { tab: "color", key: "border" },
        borderRadius: 3,
        padding: 0,
        borderSides: ["top", "end", "bottom", "start"],
        arrowStart: false,
        arrowEnd: false,
        underline: false,
        strikethrough: false,
        block: false,
        markerStart: 1,
        indent: 0,
      };
      expect(script.elementStyleOf(amount)).toEqual({
        fontSize: 14,
        fontWeight: "regular",
        fontStyle: "normal",
        textAlign: "center",
        ...frame,
        color: { tab: "color", key: "red" },
      });

      sheet.updateElement(amount.id, { style: "{fontSize: 14, color: #color.nope}" });
      expect(script.elementStyleOf(sheet.findElement(amount.id) ?? amount)).toEqual({
        fontSize: 10,
        fontWeight: "regular",
        fontStyle: "normal",
        textAlign: "center",
        ...frame,
      });
      expect(script.fieldErrorsOf(amount.id).style).toMatchObject([{ code: "unknownResource" }]);
      expect(script.errorsOf(amount.id)).toMatchObject([{ code: "unknownResource" }]);
    });

    it("builds element styles on named styles and ignores what the element cannot use", () => {
      const { sheet, script, add } = setup();
      sheet.addStyle({ key: "framed", style: "{borderWidth: 1, padding: 2, color: #color.red}" });
      const title = add("text", { style: "#style.framed + {padding: 4}" });
      const image = add("image", { style: "#style.framed" });
      expect(script.elementStyleOf(title)).toMatchObject({ borderWidth: 1, padding: 4, color: { key: "red" } });
      expect(script.elementStyleOf(image)).toMatchObject({ borderWidth: 1, padding: 2 });
      expect(script.elementStyleOf(image)).not.toHaveProperty("color");
      expect(script.usesOf("#style.framed")).toMatchObject([
        { elementId: title.id, field: "style" },
        { elementId: image.id, field: "style" },
      ]);
      expect(script.usesOf("#color.red")).toMatchObject([{ kind: "style", style: "framed" }]);
    });

    it("reports broken and unknown named styles at their references", () => {
      const { sheet, script, add } = setup();
      sheet.addStyle({ key: "broken", style: "{borderWidth: -1}" });
      sheet.addStyle({ key: "loop", style: "#style.loop + {padding: 1}" });
      const title = add("text", { style: "#style.broken" });
      const other = add("text", { style: "#style.missing" });
      expect(script.styleErrorsOf("broken")).toMatchObject([{ code: "negativeLength" }]);
      expect(script.styleErrorsOf("loop")).toMatchObject([{ code: "cycle" }]);
      expect(script.fieldErrorsOf(title.id).style).toMatchObject([{ code: "styleHasErrors", params: { key: "broken" } }]);
      expect(script.unknownResources.style).toMatchObject([{ key: "missing", uses: [{ elementId: other.id }] }]);
      expect(script.namedStyleOf("broken")).toBeUndefined();
    });

    it("counts color uses in all fields and lists the unknown colors", () => {
      const { sheet, script, add } = setup();
      const title = add("text", { content: "${#color.red}", style: "{color: #color.blue}" });
      const notes = add("textarea");
      sheet.setValue(notes.id, "${1; style: {color: #color.crimson}}");

      expect(script.usesOf("#color.red")).toMatchObject([{ elementId: title.id, field: "content" }]);
      expect(script.usesOf("#color.blue")).toMatchObject([{ elementId: title.id, field: "style" }]);
      expect(script.unknownResources.color).toMatchObject([
        { key: "crimson", error: { code: "unknownResource" }, uses: [{ elementId: notes.id, controlOption: { control: "1", option: "style" } }] },
      ]);
      expect(script.referencedKeys("color", [title.id])).toEqual(["red", "blue"]);
      expect(script.unknownVariables).toEqual([]);
    });
  });

  it("hides elements whose own condition or group condition is false", () => {
    const { sheet, script, add } = setup();
    const toggle = add("checkbox", { name: "details" });
    const own = add("text", { content: "Own", visibleWhen: "details" });
    const grouped = add("text", { content: "Grouped" });
    sheet.addGroup({ id: "spells", key: "spells", visibleWhen: "!details" });
    sheet.setElementGroup([grouped.id], "spells");

    expect(script.isHidden(own.id)).toBe(true);
    expect(script.isHidden(grouped.id)).toBe(false);

    sheet.setValue(toggle.id, true);
    expect(script.isHidden(own.id)).toBe(false);
    expect(script.isHidden(grouped.id)).toBe(true);
    expect(script.isHidden(toggle.id)).toBe(false);
  });

  it("keeps elements with a broken condition visible and reports the error", () => {
    const { sheet, script, add } = setup();
    const element = add("text", { content: "Shown", visibleWhen: "1 + 1" });
    const member = add("text", { content: "Member" });
    sheet.addGroup({ id: "broken", key: "broken", visibleWhen: "level ==" });
    sheet.setElementGroup([member.id], "broken");

    expect(script.isHidden(element.id)).toBe(false);
    expect(script.fieldErrorsOf(element.id).visibleWhen.map((error) => error.code)).toEqual(["expectedType"]);
    expect(script.problemsOf(element.id).map(({ field }) => field)).toEqual(["visibleWhen"]);
    expect(script.isHidden(member.id)).toBe(false);
    expect(script.groupErrorsOf("broken")).toHaveLength(1);
    expect(script.errorsOf(member.id)).toEqual([]);
  });

  it("lists conditions and group members as uses", () => {
    const { sheet, script, add } = setup();
    add("checkbox", { name: "details" });
    const shown = add("text", { content: "Shown", visibleWhen: "details" });
    const member = add("text", { content: "Member" });
    sheet.addGroup({ id: "g", key: "extras", visibleWhen: "details && details" });
    sheet.setElementGroup([member.id], "g");

    expect(script.usesOf("details").map((use) => use.kind)).toEqual(["element", "group", "group"]);
    expect(script.usesOf("details")[0]).toMatchObject({ elementId: shown.id, field: "visibleWhen" });
    expect(script.usesOf("#group.extras")).toEqual([{ kind: "member", target: "#group.extras", elementId: member.id }]);
    expect(script.conditionErrorsOf("details")).toEqual([]);
    expect(script.conditionErrorsOf("details +").map((error) => error.code)).not.toEqual([]);
  });
});
