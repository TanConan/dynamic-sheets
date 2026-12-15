import { describe, expect, it } from "vitest";

import { declarationChoiceKeys } from "@/script/controls";
import { scopeOf } from "@/script/test-scope";
import { parseTemplate, renderTemplate, renderTemplateToValue, templateDeclarations } from "@/script/template";
import type { Value } from "@/script/values";

function renderedPart(source: string, values: Record<string, Value>) {
  const [part] = renderTemplate(parseTemplate(source, { allowDeclarations: true }), scopeOf(values));
  return part;
}

function syntaxError(source: string) {
  const [part] = parseTemplate(source, { allowDeclarations: true }).parts;
  return part?.kind === "invalid" ? part.error.code : undefined;
}

describe("inline controls", () => {
  it("renders a literal boolean with an option list as an editable checkbox", () => {
    expect(renderedPart("@{gift = true;}", { gift: true })).toMatchObject({
      kind: "value",
      control: { kind: "checkbox", name: "gift", checked: true, valueSpan: { start: 9, end: 13 }, display: "square-checkmark" },
    });
  });

  it("renders every declaration without an option list as plain text", () => {
    for (const [source, values, text] of [
      ["@{gift = true}", { gift: true }, "true"],
      ["@{ready = other}", { ready: false, other: false }, "false"],
      ["@{amount = 3}", { amount: 3 }, "3"],
    ] as const) {
      const part = renderedPart(source, values);
      expect(part).toMatchObject({ kind: "value", text });
      expect(part).not.toHaveProperty("control");
    }
  });

  it("takes the display as checkbox option", () => {
    expect(renderedPart('@{gift = true; display: "circle"}', { gift: true })).toMatchObject({
      control: { kind: "checkbox", checked: true, valueSpan: { start: 9, end: 13 }, display: "circle" },
    });
    expect(renderedPart('@{gift = false; display: "circle-checkmark"}', { gift: false })).toMatchObject({
      control: { kind: "checkbox", display: "circle-checkmark" },
    });
    expect(syntaxError("@{gift = false; checkmark: false}")).toBe("unknownOption");
  });

  it("renders a derived boolean with an option list as a checkbox without a value to edit", () => {
    const part = renderedPart("@{gift = other;}", { gift: false, other: false });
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
    expect(part).toMatchObject({
      kind: "invalid",
      error: { code: "unknownOption", params: { options: "display, min, max, step, buttons, decimals, sign, grouping, unit, style, enabled" } },
    });
    const [progress] = parseTemplate('@{hp = 7; display: "progress", size: 2}', { allowDeclarations: true }).parts;
    expect(progress).toMatchObject({
      error: {
        code: "unknownOption",
        params: { options: "display, min, max, step, buttons, width, segments, decimals, sign, grouping, unit, style, enabled" },
      },
    });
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
    expect(syntaxError("@{amount = 3; maxx: 3}")).toBe("unknownOption");
    expect(syntaxError("@{amount = 3; min: 1, min: 2}")).toBe("duplicateOption");
    expect(syntaxError('@{size = "a"; options: {a}, options: {b}}')).toBe("duplicateOption");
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
      ['@{amount = 3; display: "progress", width: 0}', { amount: 3 }, "sizeNotPositive"],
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

  it("sizes an image with width and height in em and a fit", () => {
    expect(renderedPart("${#image.portrait}", {})).not.toHaveProperty("imageSize");
    expect(renderedPart("${#image.portrait; width: 4}", {})).toMatchObject({ imageSize: { width: 4, fit: "contain" } });
    expect(renderedPart('${#image.portrait; width: 4, height: 2, fit: "cover"}', {})).toMatchObject({ imageSize: { width: 4, height: 2, fit: "cover" } });
    expect(renderedPart('@{pic = #image.portrait; height: 3, fit: "stretch"}', { pic: { tab: "image", key: "portrait" } })).toMatchObject({
      imageSize: { height: 3, fit: "stretch", verticalAlign: "center" },
    });
    expect(renderedPart('${#image.portrait; verticalAlign: "top"}', {})).toMatchObject({ imageSize: { fit: "contain", verticalAlign: "top" } });
    expect(renderTemplateToValue(parseTemplate("a ${#image.portrait; width: 2} b", { allowDeclarations: false }), scopeOf({}))).toMatchObject({
      ok: true,
      value: { parts: ["a ", { content: [{ tab: "image", key: "portrait" }], imageSize: { width: 2, fit: "contain" } }, " b"] },
    });
  });

  it("reports wrong image sizes and options that do not fit the value", () => {
    const cases: [string, Record<string, Value>, string][] = [
      ["${#image.portrait; width: 0}", {}, "sizeNotPositive"],
      ["${#image.portrait; height: -1}", {}, "sizeNotPositive"],
      ['${#image.portrait; width: "big"}', {}, "expectedType"],
      ['${#image.portrait; fit: "fill"}', {}, "invalidFit"],
      ['${#image.portrait; verticalAlign: "baseline"}', {}, "invalidVerticalAlign"],
      ['${hp; verticalAlign: "top"}', { hp: 3 }, "optionNotForType"],
      ['${#image.portrait; display: "tag"}', {}, "displayNotForType"],
      ["${hp; height: 2}", { hp: 3 }, "optionNotForType"],
      ['${name; fit: "cover"}', { name: "Ann" }, "optionNotForType"],
      ["${hp; width: 2}", { hp: 3 }, "optionNotForType"],
    ];
    for (const [source, values, code] of cases) {
      expect(renderedPart(source, values)).toMatchObject({ kind: "value", errors: [expect.objectContaining({ code })] });
    }
    expect(syntaxError('${hp; display: "progress", height: 2}')).toBe("unknownOption");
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

describe("option maps", () => {
  const tagStyle = new Map<string, Value>([
    ["display", "tag"],
    ["style", new Map<string, Value>([["fontWeight", "bold"]])],
  ]);

  function errorOf(source: string, values: Record<string, Value>) {
    const part = renderedPart(source, values);
    return part?.kind === "value" ? part.errors?.[0]?.code : part?.kind === "error" ? part.error.code : undefined;
  }

  it("takes the options of a variable holding a map", () => {
    expect(renderedPart('${"Tag me"; my_tag}', { my_tag: tagStyle })).toMatchObject({ kind: "value", tag: true, style: { fontWeight: "bold" } });
  });

  it("takes the options of a map literal and of a condition", () => {
    expect(renderedPart('${"A"; {display: "tag"}}', {})).toMatchObject({ tag: true });
    expect(renderedPart('${"A"; loud ? my_tag : {}}', { loud: true, my_tag: tagStyle })).toMatchObject({ tag: true });
    expect(renderedPart('${"A"; loud ? my_tag : {}}', { loud: false, my_tag: tagStyle })).not.toHaveProperty("tag");
  });

  it("lets later entries win and merges styles by property", () => {
    const colored = new Map<string, Value>([
      [
        "style",
        new Map<string, Value>([
          ["fontWeight", "regular"],
          ["fontSize", 2],
        ]),
      ],
    ]);
    expect(renderedPart('${"A"; my_tag, style: {fontStyle: "italic"}}', { my_tag: tagStyle })).toMatchObject({
      tag: true,
      style: { fontWeight: "bold", fontStyle: "italic" },
    });
    expect(renderedPart('${"A"; my_tag, colored}', { my_tag: tagStyle, colored })).toMatchObject({ style: { fontWeight: "regular", fontSize: 2 } });
    expect(renderedPart('${"A"; my_tag, display: "progress"}', { my_tag: tagStyle })).not.toHaveProperty("tag");
  });

  it("configures controls with option maps", () => {
    const meter = new Map<string, Value>([
      ["display", "progress"],
      ["max", 5],
      ["buttons", true],
    ]);
    expect(renderedPart("@{hp = 3; meter}", { hp: 3, meter })).toMatchObject({
      control: { kind: "number", value: 3, valueSpan: { start: 7, end: 8 }, display: "progress", range: { max: 5 }, buttons: true },
    });
    const sizes = new Map<string, Value>([
      [
        "options",
        new Map<string, Value>([
          ["s", "Small"],
          ["m", "Medium"],
        ]),
      ],
    ]);
    expect(renderedPart('@{size = "m"; sizes, display: "radio"}', { size: "m", sizes })).toMatchObject({
      control: { kind: "choice", display: "radio", choices: [{ key: "s" }, { key: "m" }] },
    });
  });

  it("keeps known option names as switches", () => {
    expect(renderedPart("@{amount = 2; {max: 4}, buttons}", { amount: 2 })).toMatchObject({ control: { kind: "number", buttons: true, range: { max: 4 } } });
  });

  it("checks the written options at parse time and the merged options when evaluating", () => {
    expect(syntaxError('${"A"; my_tag, maxx: 3}')).toBe("unknownOption");
    expect(syntaxError('${"A"; my_tag, style: {}, style: {}}')).toBe("duplicateOption");
    expect(syntaxError('${"A"; my_tag, tooltip: "Hi"}')).toBeUndefined();
    expect(errorOf('${"A"; my_tag, tooltip: "Hi"}', { my_tag: new Map() })).toBe("unknownOption");
    expect(errorOf('${"A"; nope}', {})).toBe("unknownVariable");
    expect(errorOf('${"A"; 5}', {})).toBe("expectedType");
    expect(errorOf('${"A"; {display: 3}}', {})).toBe("invalidDisplay");
    expect(errorOf('${"A"; {colour: "red"}}', {})).toBe("unknownOption");
    expect(errorOf('${"A"; {display: "tag", style: {fontWeight: "heavy"}}}', {})).toBe("invalidStyleValue");
    expect(errorOf('@{size = "a"; {display: "radio"}}', { size: "a" })).toBe("optionsRequired");
    expect(errorOf("@{amount = other; {max: 3}}", { amount: 1, other: 1 })).toBe("optionsNeedFixedValue");
    expect(errorOf('@{size = "a"; a, b}', { size: "a" })).toBe("unknownVariable");
  });

  it("points errors inside a map literal at the entry", () => {
    const part = renderedPart('${"A"; {colour: "red"}}', {});
    expect(part?.kind === "value" && part.errors?.[0]?.span).toEqual({ start: 8, end: 14 });
  });

  it("reads choice keys from option maps", () => {
    const [declaration] = templateDeclarations(parseTemplate('@{size = "m"; sizes}', { allowDeclarations: true }));
    const sizes = new Map<string, Value>([
      [
        "options",
        new Map<string, Value>([
          ["s", "S"],
          ["m", "M"],
        ]),
      ],
    ]);
    expect(declaration && declarationChoiceKeys(declaration, scopeOf({ sizes }))).toEqual(["s", "m"]);
    expect(declaration && declarationChoiceKeys(declaration)).toBeUndefined();
  });

  it("renders anonymous literals with an option list as controls of their kind", () => {
    expect(renderedPart("@{false;}", {})).toMatchObject({ kind: "value", control: { kind: "checkbox", checked: false, valueSpan: { start: 2, end: 7 } } });
    expect(renderedPart("@{12; max: 20, buttons}", {})).toMatchObject({
      control: { kind: "number", value: 12, valueSpan: { start: 2, end: 4 }, range: { min: 0, max: 20, step: 1 }, buttons: true },
    });
    expect(renderedPart("@{-2;}", {})).toMatchObject({ control: { kind: "number", value: -2, valueSpan: { start: 2, end: 4 } } });
    expect(renderedPart('@{"light"; display: "segment", options: {light, heavy: "Heavy"}}', {})).toMatchObject({
      control: { kind: "choice", value: "light", valueSpan: { start: 2, end: 9 }, display: "segment" },
    });
    expect(renderedPart("@{3; max: limit}", { limit: 5 })).toMatchObject({ control: { kind: "number", range: { max: 5 } } });
    for (const source of ["@{true;}", "@{3;}", '@{"a"; options: {a}}']) {
      expect(renderedPart(source, {})).not.toHaveProperty("control.name");
    }
  });

  it("declares no variable for an anonymous control", () => {
    const template = parseTemplate("@{true;} @{gift = false;}", { allowDeclarations: true });
    expect(templateDeclarations(template).map((declaration) => declaration.name)).toEqual(["gift"]);
  });

  it("rejects anonymous controls without a fixed value or without a semicolon", () => {
    expect(syntaxError("@{x}")).toBe("invalidDeclaration");
    expect(syntaxError("@{a + 1}")).toBe("invalidDeclaration");
    expect(syntaxError('@{x; display: "circle"}')).toBe("invalidDeclaration");
    expect(syntaxError("@{#color.red;}")).toBe("invalidDeclaration");
    expect(syntaxError("@{ = true}")).toBe("invalidDeclaration");
    expect(syntaxError("@{}")).toBe("invalidDeclaration");
    expect(syntaxError("@{true}")).toBe("anonymousControlNeedsSemicolon");
    expect(syntaxError("@{12}")).toBe("anonymousControlNeedsSemicolon");
    expect(syntaxError('@{"a"}')).toBe("anonymousControlNeedsSemicolon");
    expect(syntaxError("@{true false}")).toBe("unexpectedToken");
    expect(syntaxError('@{"a";}')).toBe("optionsRequired");
    expect(syntaxError("@{true; max: 3}")).toBe("unknownOption");
  });

  it("shows anonymous controls in the value of a named textarea like named ones", () => {
    expect(
      renderTemplateToValue(parseTemplate('@{true;} @{2; display: "progress"} @{"a"; options: {a: "Ax"}}', { allowDeclarations: true }), scopeOf({})),
    ).toMatchObject({
      ok: true,
      value: {
        parts: [{ control: { kind: "checkbox", checked: true } }, " ", { control: { kind: "number", value: 2, display: "progress" } }, " Ax"],
      },
    });
  });

  it("disables a control while its enabled option is false", () => {
    expect(renderedPart("@{arrows = 3; buttons, enabled: locked}", { arrows: 3, locked: false })).toMatchObject({
      control: { kind: "number", disabled: true },
    });
    expect(renderedPart("@{arrows = 3; enabled: locked}", { arrows: 3, locked: true })).toMatchObject({ control: { kind: "number" } });
    expect(renderedPart("@{arrows = 3; enabled: locked}", { arrows: 3, locked: true })).not.toHaveProperty("control.disabled");
    expect(syntaxError("@{arrows = 3; enabled}")).toBe("optionNeedsValue");
  });

  it("keeps a control enabled when its enabled option has an error", () => {
    const part = renderedPart("@{lit = true; enabled: 1 + 1}", { lit: true });
    expect(part).toMatchObject({ control: { kind: "checkbox" } });
    expect(part).not.toHaveProperty("control.disabled");
  });
});
