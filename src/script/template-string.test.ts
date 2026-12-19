import { describe, expect, it } from "vitest";

import { evaluateExpression } from "@/script/evaluator";
import { parseExpression } from "@/script/parser";
import { scopeOf } from "@/script/test-scope";
import { parseTemplate, renderTemplate, templateDeclarations } from "@/script/template";
import { isPresentedPart, stringParts, type Value } from "@/script/values";

function valueOf(source: string, variables: Record<string, Value> = {}) {
  const parsed = parseExpression(source);
  if (!parsed.ok) {
    throw new Error(`Unexpected parse error ${parsed.error.code}`);
  }
  const result = evaluateExpression(parsed.value, scopeOf(variables));
  if (!result.ok) {
    throw new Error(`Unexpected error ${result.error.code}`);
  }
  return result.value;
}

describe("template strings", () => {
  it("evaluates ${…} inside a string literal", () => {
    expect(valueOf('"Costs ${cost} gold"', { cost: 3 })).toBe("Costs 3 gold");
  });

  it("keeps a string without tags a plain string, escapes included", () => {
    expect(valueOf('"a \\${b} \\"c\\""')).toBe('a ${b} "c"');
  });

  it("nests template strings and quotes inside tags", () => {
    expect(valueOf('"a ${"b ${"c"}"} d"')).toBe("a b c d");
    expect(valueOf('"x ${"}"} y"')).toBe("x } y");
  });

  it("keeps the presentation of a value with a style as markup", () => {
    const value = valueOf('"HP ${hp; style: {fontWeight: "bold"}}"', { hp: 7 });
    const parts = stringParts(value);
    expect(parts[0]).toBe("HP ");
    expect(isPresentedPart(parts[1] ?? "")).toBe(true);
  });

  it("fails with the error of a nested tag", () => {
    const parsed = parseExpression('"a ${missing}"');
    if (!parsed.ok) {
      throw new Error("parse");
    }
    const result = evaluateExpression(parsed.value, scopeOf({}));
    expect(result.ok ? undefined : result.error.code).toBe("unknownVariable");
  });

  it("refuses controls in expression fields", () => {
    const parsed = parseExpression('"a @{3;}"');
    if (!parsed.ok) {
      throw new Error("parse");
    }
    const result = evaluateExpression(parsed.value, scopeOf({}));
    expect(result.ok ? undefined : result.error.code).toBe("declarationNotAllowed");
  });

  it("keeps controls in a textarea operable, with their place in the source", () => {
    const source = '${"Arrows: @{12;} left"}';
    const [part] = renderTemplate(parseTemplate(source, { allowDeclarations: true }), scopeOf({}));
    if (part?.kind !== "value") {
      throw new Error("Expected a value");
    }
    const control = stringParts(part.value).find(isPresentedPart)?.control;
    expect(control?.kind === "number" ? control.valueSpan : undefined).toEqual({ start: source.indexOf("12"), end: source.indexOf("12") + 2 });
  });

  it("declares variables in wrapper strings only", () => {
    const wrapped = parseTemplate('${"Arrows: @{arrows = 12;}"; style: {fontWeight: "bold"}}', { allowDeclarations: true });
    expect(templateDeclarations(wrapped).map((declaration) => declaration.name)).toEqual(["arrows"]);
    const conditional = parseTemplate('${c ? "@{arrows = 12;}" : ""}', { allowDeclarations: true });
    expect(conditional.parts[0]).toMatchObject({ kind: "invalid", error: { code: "declarationNotFixed", params: { name: "arrows" } } });
  });
});
