import { describe, expect, it } from "vitest";

import { failure, scriptError, success } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { parseExpression } from "@/script/parser";
import type { Value } from "@/script/values";

function scopeOf(values: Record<string, Value>, broken: string[] = []): Scope {
  return {
    lookup: (name) => {
      if (broken.includes(name)) {
        return failure(scriptError("divisionByZero", {}));
      }
      const value = values[name];
      return value === undefined ? undefined : success(value);
    },
  };
}

function evaluate(source: string, scope: Scope = scopeOf({})) {
  const parsed = parseExpression(source);
  if (!parsed.ok) {
    throw new Error(`Unexpected parse error ${parsed.error.code}`);
  }
  return evaluateExpression(parsed.value, scope);
}

function valueOf(source: string, scope?: Scope) {
  const result = evaluate(source, scope);
  if (!result.ok) {
    throw new Error(`Unexpected error ${result.error.code}`);
  }
  return result.value;
}

function errorOf(source: string, scope?: Scope) {
  const result = evaluate(source, scope);
  if (result.ok) {
    throw new Error(`Expected an error but got ${String(result.value)}`);
  }
  return result.error;
}

describe("evaluateExpression", () => {
  it.each<[string, Value]>([
    ["1 + 2 * 3", 7],
    ["(1 + 2) * 3", 9],
    ["7 % 3", 1],
    ["10 / 4", 2.5],
    ["-3 + 1", -2],
    ["1 < 2", true],
    ["2 <= 2", true],
    ["3 > 4", false],
    ["4 >= 5", false],
    ["1 == 1", true],
    ['"a" == "a"', true],
    ['1 == "1"', false],
    ["true != false", true],
    ["!true", false],
    ["true && false", false],
    ["false || true", true],
    ["true ? 1 : 2", 1],
    ['"Count: " + 2', "Count: 2"],
    ['1.239 + "x"', "1.24x"],
    ['true + "!"', "true!"],
  ])("evaluates %s", (source, expected) => {
    expect(valueOf(source)).toBe(expected);
  });

  it("evaluates expressions with variables", () => {
    const scope = scopeOf({ price: 14, has_discount: true, subtotal: 30 });
    expect(valueOf("price * 2", scope)).toBe(28);
    expect(valueOf("floor((price - 10) / 3)", scope)).toBe(1);
    expect(valueOf("has_discount ? subtotal - 5 : subtotal", scope)).toBe(25);
  });

  it.each<[string, Value]>([
    ["floor(2.7)", 2],
    ["ceil(2.1)", 3],
    ["round(2.5)", 3],
    ["abs(-4)", 4],
    ["min(4, 2, 8)", 2],
    ["max(4)", 4],
    ["signed(3)", "+3"],
    ["signed(0)", "+0"],
    ["signed(-1)", "-1"],
    ["signed(1.256)", "+1.26"],
  ])("evaluates builtin %s", (source, expected) => {
    expect(valueOf(source)).toBe(expected);
  });

  it("short-circuits logical operators and conditionals", () => {
    expect(valueOf("false && unknown")).toBe(false);
    expect(valueOf("true || unknown")).toBe(true);
    expect(valueOf("true ? 1 : unknown")).toBe(1);
    expect(valueOf("false ? 1 / 0 : 2")).toBe(2);
  });

  it("reports unknown variables with their span", () => {
    expect(errorOf("1 + missing")).toMatchObject({ code: "unknownVariable", params: { name: "missing" }, span: { start: 4, end: 11 } });
  });

  it("reports variables that have errors themselves", () => {
    expect(errorOf("1 + broken", scopeOf({}, ["broken"]))).toMatchObject({ code: "dependencyError", params: { name: "broken" } });
  });

  it.each([
    ['1 - "a"', { code: "typeMismatch", params: { operator: "-", expected: "number", actual: "string" } }],
    ["true + 1", { code: "typeMismatch", params: { operator: "+", expected: "number", actual: "boolean" } }],
    ["!1", { code: "typeMismatch", params: { operator: "!", expected: "boolean", actual: "number" } }],
    ['-"a"', { code: "typeMismatch", params: { operator: "-", expected: "number", actual: "string" } }],
    ["1 && true", { code: "typeMismatch", params: { operator: "&&", expected: "boolean", actual: "number" } }],
    ["false || 1", { code: "typeMismatch", params: { operator: "||", expected: "boolean", actual: "number" } }],
    ['"a" < "b"', { code: "typeMismatch", params: { operator: "<", expected: "number", actual: "string" } }],
    ["1 ? 2 : 3", { code: "typeMismatch", params: { operator: "?", expected: "boolean", actual: "number" } }],
    ["1 / 0", { code: "divisionByZero" }],
    ["1 % 0", { code: "divisionByZero" }],
    ["roll(2)", { code: "unknownFunction", params: { name: "roll" } }],
    ["floor()", { code: "invalidArgumentCount", params: { name: "floor", expected: 1 } }],
    ["floor(1, 2)", { code: "invalidArgumentCount", params: { name: "floor", expected: 1 } }],
    ["max()", { code: "tooFewArguments", params: { name: "max", minimum: 1 } }],
    ['abs("a")', { code: "invalidArgumentType", params: { name: "abs", expected: "number", actual: "string" } }],
  ])("reports %s", (source, expected) => {
    expect(errorOf(source)).toMatchObject(expected);
  });

  it("evaluates maps in the order of their entries", () => {
    const map = valueOf('{s: "Small", m, l: "L" + size}', scopeOf({ size: 3 }));
    expect(map).toEqual(
      new Map([
        ["s", "Small"],
        ["m", "m"],
        ["l", "L3"],
      ]),
    );
    expect(map instanceof Map && [...map.keys()]).toEqual(["s", "m", "l"]);
    expect(valueOf("{}")).toEqual(new Map());
  });

  it("reads map entries by name and by key expression", () => {
    const scope = scopeOf({
      sizes: new Map<string, Value>([
        ["s", "Small"],
        ["two words", 2],
        ["nested", new Map([["ok", true]])],
      ]),
      key: "s",
    });
    expect(valueOf("sizes.s", scope)).toBe("Small");
    expect(valueOf("sizes[key]", scope)).toBe("Small");
    expect(valueOf('sizes["two" + " words"] * 2', scope)).toBe(4);
    expect(valueOf("sizes.nested.ok", scope)).toBe(true);
    expect(valueOf('{a: 1, b: 2}["b"]', scope)).toBe(2);
  });

  it("compares maps by their entries, regardless of the order", () => {
    expect(valueOf("{a: 1, b: {c}} == {b: {c}, a: 1}")).toBe(true);
    expect(valueOf("{a: 1} == {a: 1, b: 2}")).toBe(false);
    expect(valueOf('{a: 1} != {a: "1"}')).toBe(true);
    expect(valueOf("{a: 1} == 1")).toBe(false);
  });

  it("concatenates the rendered map with strings", () => {
    expect(valueOf('"Sizes: " + {s: "Small", m: 1}')).toBe('Sizes: {s: "Small", m: 1}');
  });

  it.each([
    ["{a: 1}.b", { code: "unknownKey", params: { key: "b" }, span: { start: 7, end: 8 } }],
    ["{a: 1}[1]", { code: "typeMismatch", params: { operator: "[]", expected: "string", actual: "number" } }],
    ["(1).a", { code: "expectedType", params: { expected: "map", actual: "number" } }],
    ["{a: 1} + 1", { code: "typeMismatch", params: { operator: "+", expected: "number", actual: "map" } }],
    ["{a: 1} < {a: 2}", { code: "typeMismatch", params: { operator: "<", expected: "number", actual: "map" } }],
    ["floor({})", { code: "invalidArgumentType", params: { name: "floor", expected: "number", actual: "map" } }],
    ["{a: missing}", { code: "unknownVariable", params: { name: "missing" } }],
  ])("reports %s for maps", (source, expected) => {
    expect(errorOf(source)).toMatchObject(expected);
  });

  it("rejects results that are not finite", () => {
    expect(errorOf(`1${"0".repeat(308)} * 10`)).toMatchObject({ code: "invalidNumber" });
  });
});
