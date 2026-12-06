import { describe, expect, it } from "vitest";

import { scopeOf } from "@/script/test-scope";
import { parseExpressionField, parseTemplate, renderTemplate, renderTemplateToString, templateDeclarations, templateDependencies } from "@/script/template";
import type { Value } from "@/script/values";

const textarea = { allowDeclarations: true };
const staticText = { allowDeclarations: false };

function rendered(source: string, values: Record<string, Value>, options = textarea) {
  const result = renderTemplateToString(parseTemplate(source, options), scopeOf(values));
  return result.ok ? result.value : `error:${result.error.code}`;
}

describe("parseExpressionField", () => {
  it("accepts a plain expression or one wrapped like in templates", () => {
    const plain = parseExpressionField("limit * 2");
    const wrapped = parseExpressionField(" ${limit * 2} ");
    expect(plain.ok && plain.value.kind).toBe("binary");
    expect(wrapped.ok && wrapped.value).toMatchObject({ kind: "binary", span: { start: 3, end: 12 } });
  });

  it("reports errors at their position in the field", () => {
    expect(parseExpressionField("${limit *}")).toMatchObject({ ok: false, error: { code: "unexpectedEnd", span: { start: 9 } } });
  });
});

describe("parseTemplate", () => {
  it("splits text, expressions and declarations", () => {
    const template = parseTemplate("Items @{items = 3}, total ${items * 2}", textarea);
    expect(template.parts.map((part) => [part.kind, part.span])).toEqual([
      ["text", { start: 0, end: 6 }],
      ["declaration", { start: 6, end: 18 }],
      ["text", { start: 18, end: 26 }],
      ["expression", { start: 26, end: 38 }],
    ]);
  });

  it("keeps spans of inner expressions relative to the template", () => {
    const [, part] = parseTemplate("ab ${ x }", textarea).parts;
    expect(part?.kind === "expression" && part.expression.span).toEqual({ start: 6, end: 7 });
  });

  it("treats escaped tags as text", () => {
    const template = parseTemplate(String.raw`Costs \${price} and \@{x = 1}`, textarea);
    expect(template.parts).toEqual([{ kind: "text", text: "Costs ${price} and @{x = 1}", span: { start: 0, end: 29 } }]);
  });

  it("leaves unrelated dollar signs, at signs and backslashes alone", () => {
    expect(rendered(String.raw`5 $ and me@mail \n {}`, {})).toBe(String.raw`5 $ and me@mail \n {}`);
  });

  it("ignores closing braces inside strings", () => {
    expect(rendered('${"a}b" + "\\"}"}', {})).toBe('a}b"}');
  });

  it("ends a tag at the brace that matches its opening", () => {
    expect(rendered('${ {a: "}", b: 2}.b } and ${"{"}', {})).toBe("2 and {");
    const template = parseTemplate('@{size = "m"; options: {s, m}} rest', textarea);
    expect(template.parts.map((part) => part.kind)).toEqual(["declaration", "text"]);
    expect(parseTemplate("${ {a: 1 }", textarea).parts).toMatchObject([{ kind: "invalid", error: { code: "unterminatedTemplate" } }]);
  });

  it("renders maps like their literal", () => {
    expect(rendered('${ {s: "Small", "two words": 1.256, nested: {ok: true}} }', {})).toBe('{s: "Small", "two words": 1.26, nested: {ok: true}}');
  });

  it("marks unterminated tags as invalid until the end", () => {
    const template = parseTemplate("Sum ${sum + 1", textarea);
    expect(template.parts.at(-1)).toMatchObject({ kind: "invalid", source: "${sum + 1", error: { code: "unterminatedTemplate" } });
  });

  it("marks expressions with syntax errors as invalid", () => {
    const [part] = parseTemplate("${1 +}", textarea).parts;
    expect(part).toMatchObject({ kind: "invalid", source: "${1 +}", error: { code: "unexpectedEnd" } });
  });

  it("rejects declarations where they are not allowed", () => {
    const [part] = parseTemplate("@{x = 1}", staticText).parts;
    expect(part).toMatchObject({ kind: "invalid", error: { code: "declarationNotAllowed" } });
  });

  it("rejects malformed declarations", () => {
    const [part] = parseTemplate("@{3}", textarea).parts;
    expect(part).toMatchObject({ kind: "invalid", error: { code: "invalidDeclaration" } });
  });

  it("collects declarations and dependencies", () => {
    const template = parseTemplate("@{items = count + 1} ${items * factor} ${factor}", textarea);
    expect(templateDeclarations(template).map((declaration) => declaration.name)).toEqual(["items"]);
    expect(templateDependencies(template)).toEqual(["items", "factor"]);
  });
});

describe("renderTemplate", () => {
  it("renders text with expressions", () => {
    expect(rendered("Price: ${price * 2} EUR", { price: 5 })).toBe("Price: 10 EUR");
  });

  it("renders declarations with the value of their variable", () => {
    expect(rendered("Items: @{items = 3}", { items: 3 })).toBe("Items: 3");
  });

  it("formats numbers with at most two fraction digits", () => {
    expect(rendered("${10 / 3} ${0.5 + 0.25} ${2.0} ${-0.001}", {})).toBe("3.33 0.75 2 0");
  });

  it("renders errors as error parts with their source", () => {
    const parts = renderTemplate(parseTemplate("Sum ${sum}!", textarea), scopeOf({}));
    expect(parts).toEqual([
      { kind: "text", text: "Sum ", span: { start: 0, end: 4 } },
      { kind: "error", source: "${sum}", error: expect.objectContaining({ code: "unknownVariable" }), span: { start: 4, end: 10 } },
      { kind: "text", text: "!", span: { start: 10, end: 11 } },
    ]);
  });

  it("fails as a whole when rendering to a string", () => {
    expect(rendered("ok ${missing}", {})).toBe("error:unknownVariable");
  });
});

describe("rendered values", () => {
  it("renders colors as values and maps with their references, but a color never as text", () => {
    const [part] = renderTemplate(parseTemplate("${#color.red}", staticText), scopeOf({}));
    expect(part).toMatchObject({ kind: "value", value: { tab: "color", key: "red" }, text: "#color.red" });
    expect(rendered("${ {hp: #color.red} }", {})).toBe("{hp: #color.red}");
    expect(rendered("Color: ${#color.red}", {})).toBe("error:referenceAsText");
    expect(rendered('Color: ${"x" + #color.red}', {})).toBe("error:referenceAsText");
  });

  it("renders a string with references as one value", () => {
    const [part] = renderTemplate(parseTemplate('${#color.red + " Red!"}', staticText), scopeOf({}));
    expect(part).toMatchObject({ kind: "value", value: { parts: [{ tab: "color", key: "red" }, " Red!"] }, text: "#color.red Red!" });
  });

  it("keeps the evaluated style of a value and reports style errors on the value", () => {
    const [styled] = renderTemplate(parseTemplate("${hp; style: {color: #color.red}}", staticText), scopeOf({ hp: 3 }));
    expect(styled).toMatchObject({ kind: "value", text: "3", style: { color: { tab: "color", key: "red" } } });
    const [broken] = renderTemplate(parseTemplate("${hp; style: {colour: #color.red}}", staticText), scopeOf({ hp: 3 }));
    expect(broken).toMatchObject({ kind: "value", text: "3", errors: [{ code: "unknownStyleProperty" }] });
    expect(broken?.kind === "value" && broken.style).toBeUndefined();
  });

  it("styles declarations without a fixed value too", () => {
    const [part] = renderTemplate(parseTemplate('@{total = a + b; style: {fontWeight: "bold"}}', textarea), scopeOf({ total: 5, a: 2, b: 3 }));
    expect(part).toMatchObject({ kind: "value", text: "5", style: { fontWeight: "bold" } });
    expect(part?.kind === "value" && part.control).toBeUndefined();
  });

  it("shows a boolean as a disabled checkbox with the display of its options", () => {
    const [part] = renderTemplate(parseTemplate('${!tired; display: "circle"}', staticText), scopeOf({ tired: false }));
    expect(part).toMatchObject({ kind: "value", control: { kind: "checkbox", checked: true, display: "circle" } });
    expect(part?.kind === "value" && part.control?.kind === "checkbox" && part.control.valueSpan).toBeUndefined();
  });

  it("shows a number as a read-only progress bar with the options of the inline bar", () => {
    const [part] = renderTemplate(parseTemplate('${hp; display: "progress", max: hp_max, segments: 1}', staticText), scopeOf({ hp: 4, hp_max: 8 }));
    expect(part).toMatchObject({
      kind: "value",
      control: { kind: "number", display: "progress", value: 4, range: { min: 0, max: 8 }, width: 6, segments: 1 },
    });
    expect(part?.kind === "value" && part.control?.kind === "number" && part.control.valueSpan).toBeUndefined();
  });

  it("rejects displays that do not fit the value", () => {
    const [part] = renderTemplate(parseTemplate('${"x"; display: "progress"}', staticText), scopeOf({}));
    expect(part).toMatchObject({ kind: "value", text: "x", errors: [{ code: "displayNotForType", params: { display: "progress", type: "string" } }] });
  });
});
