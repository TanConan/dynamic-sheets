import { describe, expect, it } from "vitest";

import { parseExpression } from "@/script/parser";
import { parseTemplate, templateDeclarations } from "@/script/template";
import { NO_RESOURCES } from "@/script/test-scope";
import type { Value } from "@/script/values";
import { evaluateVariables, type VariableDefinition } from "@/script/variables";

function expression(name: string, source: string): VariableDefinition<string> {
  const parsed = parseExpression(source);
  if (!parsed.ok) {
    throw new Error(`Unexpected parse error ${parsed.error.code}`);
  }
  return { name, source: { kind: "expression", expression: parsed.value }, origin: name };
}

function value(name: string, constant: Value): VariableDefinition<string> {
  return { name, source: { kind: "value", value: constant }, origin: name };
}

function textarea(name: string, source: string): VariableDefinition<string>[] {
  const template = parseTemplate(source, { allowDeclarations: true });
  const declarations = templateDeclarations(template).map((declaration): VariableDefinition<string> => ({
    name: declaration.name,
    source: { kind: "expression", expression: declaration.expression },
    origin: name,
  }));
  return [{ name, source: { kind: "template", template }, origin: name }, ...declarations];
}

function results(definitions: VariableDefinition<string>[]) {
  const evaluation = evaluateVariables(definitions, NO_RESOURCES);
  return Object.fromEntries(
    [...evaluation.variables].map(([name, variable]) => [name, variable.result.ok ? variable.result.value : variable.result.error.code]),
  );
}

describe("evaluateVariables", () => {
  it("evaluates definitions in dependency order regardless of their order", () => {
    expect(
      results([
        expression("total", "has_discount ? subtotal - 5 : subtotal"),
        expression("subtotal", "price * quantity"),
        value("has_discount", true),
        value("price", 15),
        value("quantity", 2),
      ]),
    ).toEqual({ total: 25, subtotal: 30, has_discount: true, price: 15, quantity: 2 });
  });

  it("evaluates textareas with their own declarations", () => {
    expect(results(textarea("notes", "Items: @{items = 3}, total ${items * 2}"))).toEqual({
      notes: "Items: 3, total 6",
      items: 3,
    });
  });

  it("marks all definitions of a duplicated name and their dependents", () => {
    const evaluation = evaluateVariables([value("price", 1), expression("price", "2"), expression("double", "price * 2")], NO_RESOURCES);
    expect(evaluation.variables.get("price")?.definitions).toHaveLength(2);
    expect(evaluation.variables.get("price")?.result).toMatchObject({ ok: false, error: { code: "duplicateDeclaration" } });
    expect(evaluation.variables.get("double")?.result).toMatchObject({ ok: false, error: { code: "dependencyError" } });
  });

  it("detects cycles and propagates them to dependents", () => {
    const evaluation = evaluateVariables(
      [expression("a", "b + 1"), expression("b", "c + 1"), expression("c", "a + 1"), expression("d", "a"), value("e", 1)],
      NO_RESOURCES,
    );
    for (const name of ["a", "b", "c"]) {
      expect(evaluation.variables.get(name)?.result).toMatchObject({ ok: false, error: { code: "cycle", params: { names: "a, b, c" } } });
    }
    expect(evaluation.variables.get("d")?.result).toMatchObject({ ok: false, error: { code: "dependencyError", params: { name: "a" } } });
    expect(evaluation.variables.get("e")?.result).toEqual({ ok: true, value: 1 });
  });

  it("detects self references", () => {
    expect(results([expression("a", "a + 1")])).toEqual({ a: "cycle" });
  });

  it("detects cycles through a textarea and its declarations", () => {
    expect(results(textarea("notes", "@{count = 1} ${notes}"))).toEqual({ notes: "cycle", count: 1 });
  });

  it("rejects invalid and reserved names", () => {
    expect(results([value("", 1), value("2fast", 1), value("floor", 1), value("true", 1)])).toEqual({
      "": "invalidName",
      "2fast": "invalidName",
      floor: "reservedName",
      true: "reservedName",
    });
  });

  it("reports unknown variables as evaluation errors", () => {
    expect(results([expression("a", "missing + 1")])).toEqual({ a: "unknownVariable" });
  });

  it("evaluates named styles together with the variables they read and that read them", () => {
    const styles = new Map([
      ["base", parseExpression("{padding: pad}")],
      ["card", parseExpression("#style.base + {borderWidth: 1}")],
    ]);
    const evaluation = evaluateVariables([value("pad", 2), expression("framed", "#style.card")], NO_RESOURCES, styles);
    const card = new Map([
      ["padding", 2],
      ["borderWidth", 1],
    ]);
    expect(evaluation.styles.get("card")).toEqual({ ok: true, value: card });
    expect(evaluation.variables.get("framed")?.result).toEqual({ ok: true, value: card });
    expect(evaluation.styleOf?.("card")).toEqual({ ok: true, value: card });
    expect(evaluation.styleOf?.("missing")).toBeUndefined();
  });

  it("reports cycles, invalid properties and parse errors of named styles", () => {
    const styles = new Map([
      ["a", parseExpression("#style.b")],
      ["b", parseExpression("#style.a + {}")],
      ["wrong", parseExpression("{borderWidth: -1}")],
      ["broken", parseExpression("{padding: }")],
      ["user", parseExpression("#style.wrong")],
    ]);
    const evaluation = evaluateVariables([], NO_RESOURCES, styles);
    const codes = Object.fromEntries([...evaluation.styles].map(([key, result]) => [key, result.ok ? "ok" : result.error.code]));
    expect(codes).toEqual({ a: "cycle", b: "cycle", wrong: "negativeLength", broken: "unexpectedToken", user: "styleHasErrors" });
  });

  it("exposes dependencies and a scope for lookups", () => {
    const evaluation = evaluateVariables([value("x", 2), expression("y", "x * x")], NO_RESOURCES);
    expect(evaluation.variables.get("y")?.dependencies).toEqual(["x"]);
    expect(evaluation.lookup("y")).toEqual({ ok: true, value: 4 });
    expect(evaluation.lookup("z")).toBeUndefined();
  });
});
