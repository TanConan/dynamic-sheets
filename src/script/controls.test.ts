import { describe, expect, it } from "vitest";

import { declarationChoiceKeys } from "@/script/controls";
import { success } from "@/script/errors";
import type { Scope } from "@/script/evaluator";
import { parseTemplate, renderTemplate, templateDeclarations } from "@/script/template";
import type { Value } from "@/script/values";

function scopeOf(values: Record<string, Value>): Scope {
  return {
    lookup: (name) => {
      const value = values[name];
      return value === undefined ? undefined : success(value);
    },
  };
}

function renderedPart(source: string, values: Record<string, Value>) {
  const [part] = renderTemplate(parseTemplate(source, { allowDeclarations: true }), scopeOf(values));
  return part;
}

function syntaxError(source: string) {
  const [part] = parseTemplate(source, { allowDeclarations: true }).parts;
  return part?.kind === "invalid" ? part.error.code : undefined;
}

describe("inline controls", () => {
  it("renders a literal boolean as an editable checkbox", () => {
    expect(renderedPart("@{gift = true}", { gift: true })).toMatchObject({
      kind: "value",
      control: { kind: "checkbox", checked: true, valueSpan: { start: 9, end: 13 }, display: "square", checkmark: true },
    });
  });

  it("takes display and checkmark as checkbox options", () => {
    expect(renderedPart('@{gift = true; display: "circle", checkmark: false}', { gift: true })).toMatchObject({
      control: { kind: "checkbox", checked: true, valueSpan: { start: 9, end: 13 }, display: "circle", checkmark: false },
    });
    expect(renderedPart("@{gift = false; checkmark: off}", { gift: false, off: false })).toMatchObject({
      control: { kind: "checkbox", display: "square", checkmark: false },
    });
    expect(renderedPart("@{gift = false; checkmark: 1}", { gift: false })).toMatchObject({
      kind: "value",
      errors: [{ code: "expectedType", params: { expected: "boolean", actual: "number" } }],
    });
    expect(renderedPart("@{gift = false; checkmark: 1}", { gift: false })).not.toHaveProperty("control");
  });

  it("renders a derived boolean as a checkbox without a value to edit", () => {
    const part = renderedPart("@{gift = other}", { gift: false, other: false });
    expect(part).toMatchObject({ kind: "value", control: { kind: "checkbox", checked: false } });
    expect(part?.kind === "value" && part.control?.kind === "checkbox" && part.control.valueSpan).toBeUndefined();
  });

  it("renders an expression with a boolean result as a checkbox without a value to edit", () => {
    const part = renderedPart("Free: ${free_shipping}", { free_shipping: true });
    expect(part).toMatchObject({ kind: "text" });
    const [, expression] = renderTemplate(parseTemplate("Free: ${free_shipping}", { allowDeclarations: true }), scopeOf({ free_shipping: true }));
    expect(expression).toMatchObject({ kind: "value", text: "true", control: { kind: "checkbox", name: "free_shipping", checked: true } });
    expect(expression?.kind === "value" && expression.control?.kind === "checkbox" && expression.control.valueSpan).toBeUndefined();
    const [number] = renderTemplate(parseTemplate("${1 + 1}", { allowDeclarations: false }), scopeOf({}));
    expect(number).not.toHaveProperty("control");
  });

  it("renders numbers and text without options as plain values", () => {
    expect(renderedPart("@{amount = 3}", { amount: 3 })).not.toHaveProperty("control");
    expect(renderedPart('@{name = "Bob"}', { name: "Bob" })).not.toHaveProperty("control");
  });

  it("renders a number with options as a number control", () => {
    expect(renderedPart("@{amount = 4; min: 2, max: limit, step: 2, buttons}", { amount: 4, limit: 10 })).toMatchObject({
      control: { kind: "number", value: 4, valueSpan: { start: 11, end: 12 }, range: { min: 2, max: 10, step: 2 }, buttons: true },
    });
  });

  it("uses the defaults of number elements for missing options", () => {
    expect(renderedPart("@{amount = 3;}", { amount: 3 })).toMatchObject({
      control: { kind: "number", range: { min: 0, max: 20, step: 1 }, buttons: false, display: "dropdown", segments: 0, width: 6 },
    });
  });

  it("shows a number as a progress bar with width and segments from expressions", () => {
    expect(renderedPart('@{hp = 7; display: "progress", max: hp_max, width: hp_max / 2, segments: 5}', { hp: 7, hp_max: 20 })).toMatchObject({
      control: { kind: "number", value: 7, display: "progress", range: { min: 0, max: 20, step: 1 }, width: 10, segments: 5 },
    });
    expect(renderedPart('@{hp = 7; display: "progress"}', { hp: 7 })).toMatchObject({
      control: { kind: "number", display: "progress", width: 6, segments: 0 },
    });
  });

  it("allows width and segments only for progress bars", () => {
    expect(syntaxError('@{hp = 7; display: "progress", width: 4, segments: 2}')).toBeUndefined();
    expect(syntaxError('@{hp = 7; width: 4, display: "progress"}')).toBeUndefined();
    expect(syntaxError("@{hp = 7; width: 4}")).toBe("unknownOption");
    expect(syntaxError('@{hp = 7; display: "dropdown", segments: 2}')).toBe("unknownOption");
    expect(syntaxError("@{gift = true; width: 4}")).toBe("unknownOption");
    const [part] = parseTemplate("@{hp = 7; segments: 2}", { allowDeclarations: true }).parts;
    expect(part).toMatchObject({ kind: "invalid", error: { code: "unknownOption", params: { options: "display, min, max, step, buttons" } } });
    const [progress] = parseTemplate('@{hp = 7; display: "progress", size: 2}', { allowDeclarations: true }).parts;
    expect(progress).toMatchObject({ error: { code: "unknownOption", params: { options: "display, min, max, step, buttons, width, segments" } } });
  });

  it("treats negative numbers as fixed values", () => {
    expect(renderedPart("@{amount = -3; min: -5}", { amount: -3 })).toMatchObject({
      control: { kind: "number", value: -3, valueSpan: { start: 11, end: 13 } },
    });
  });

  it("renders text with an options map as a dropdown selection with labels", () => {
    expect(renderedPart('@{size = "m"; options: {s, m: "Medium", l: "L" + 1}}', { size: "m" })).toMatchObject({
      control: {
        kind: "choice",
        value: "m",
        display: "dropdown",
        choices: [
          { key: "s", label: "s" },
          { key: "m", label: "Medium" },
          { key: "l", label: "L1" },
        ],
      },
    });
  });

  it("takes the display of a selection and options from any expression with a map result", () => {
    expect(renderedPart('@{size = "m"; display: "segment", options: sizes}', { size: "m", sizes: new Map([["m", "Medium"]]) })).toMatchObject({
      control: { kind: "choice", display: "segment", choices: [{ key: "m", label: "Medium" }] },
    });
    expect(renderedPart('@{size = "b"; options: big ? {a, b} : {a}, display: "radio"}', { size: "b", big: true })).toMatchObject({
      control: { kind: "choice", display: "radio", choices: [{ key: "a" }, { key: "b" }] },
    });
  });

  it("reports invalid options as syntax errors", () => {
    expect(syntaxError("@{amount = other; max: 3}")).toBe("optionsNeedFixedValue");
    expect(syntaxError("@{gift = true; buttons}")).toBe("unknownOption");
    expect(syntaxError("@{gift = true; circle}")).toBe("unknownOption");
    expect(syntaxError("@{amount = 3; maxx: 3}")).toBe("unknownOption");
    expect(syntaxError("@{amount = 3; min: 1, min: 2}")).toBe("duplicateOption");
    expect(syntaxError('@{size = "a"; options: {a}, options: {b}}')).toBe("duplicateOption");
    expect(syntaxError('@{size = "a"; a, b}')).toBe("unknownOption");
    expect(syntaxError("@{amount = 3; min}")).toBe("optionNeedsValue");
    expect(syntaxError('@{size = "a"; options}')).toBe("optionNeedsValue");
    expect(syntaxError("@{gift = true;}")).toBeUndefined();
  });

  it("requires a non-empty options map for selections", () => {
    expect(syntaxError('@{size = "a";}')).toBe("optionsRequired");
    expect(syntaxError('@{size = "a"; display: "radio"}')).toBe("optionsRequired");
    expect(syntaxError('@{size = "a"; options: {}}')).toBe("noOptions");
  });

  it("accepts only the displays of the control, written as text", () => {
    expect(syntaxError('@{size = "a"; display: "segment", options: {a}}')).toBeUndefined();
    expect(syntaxError('@{size = "a"; display: "circle", options: {a}}')).toBe("invalidDisplay");
    expect(syntaxError('@{size = "a"; display: segment, options: {a}}')).toBe("invalidDisplay");
    expect(syntaxError('@{gift = true; display: "dropdown"}')).toBe("invalidDisplay");
    expect(syntaxError('@{amount = 3; display: "progress"}')).toBeUndefined();
    expect(syntaxError('@{amount = 3; display: "radio"}')).toBe("invalidDisplay");
    const [part] = parseTemplate('@{size = "a"; display: "x", options: {a}}', { allowDeclarations: true }).parts;
    expect(part).toMatchObject({ kind: "invalid", error: { code: "invalidDisplay", params: { displays: '"dropdown", "radio", "segment"' } } });
  });

  it("keeps the value but drops the control on evaluation errors", () => {
    const cases: [string, Record<string, Value>, string][] = [
      ["@{amount = 3; max: 1, min: 2}", { amount: 3 }, "maxBelowMin"],
      ["@{amount = 3; step: 0}", { amount: 3 }, "stepNotPositive"],
      ['@{amount = 3; max: "x"}', { amount: 3 }, "expectedType"],
      ["@{amount = 3; buttons: 1}", { amount: 3 }, "expectedType"],
      ['@{amount = 3; display: "progress", segments: -1}', { amount: 3 }, "segmentsNegative"],
      ['@{amount = 3; display: "progress", segments: "a"}', { amount: 3 }, "expectedType"],
      ['@{amount = 3; display: "progress", width: 0}', { amount: 3 }, "widthNotPositive"],
      ['@{amount = 3; display: "progress", width: missing}', { amount: 3 }, "unknownVariable"],
      ['@{size = "x"; options: {a, b}}', { size: "x" }, "notAnOption"],
      ['@{size = "a"; options: {a: missing}}', { size: "a" }, "unknownVariable"],
      ['@{size = "a"; options: sizes}', { size: "a", sizes: "a" }, "expectedType"],
      ['@{size = "a"; options: empty}', { size: "a", empty: new Map() }, "noOptions"],
    ];
    for (const [source, values, code] of cases) {
      const part = renderedPart(source, values);
      expect(part).toMatchObject({ kind: "value", errors: [expect.objectContaining({ code })] });
      expect(part).not.toHaveProperty("control");
    }
  });

  it("lists the keys of a selection, from its literal or from the evaluated options", () => {
    const declarationOf = (source: string) => templateDeclarations(parseTemplate(source, { allowDeclarations: true }))[0];
    const literal = declarationOf('@{size = "m"; options: {s, m: "M", l}}');
    expect(literal && declarationChoiceKeys(literal)).toEqual(["s", "m", "l"]);
    const variable = declarationOf('@{size = "m"; options: sizes}');
    expect(variable && declarationChoiceKeys(variable)).toBeUndefined();
    expect(variable && declarationChoiceKeys(variable, scopeOf({ sizes: new Map([["x", 1]]) }))).toEqual(["x"]);
    const number = declarationOf("@{amount = 3; min: 1}");
    expect(number && declarationChoiceKeys(number)).toBeUndefined();
  });
});
