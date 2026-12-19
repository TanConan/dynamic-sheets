import { describe, expect, it } from "vitest";

import type { Expression, OptionEntry } from "@/script/ast";
import { parseDeclaration, parseExpression } from "@/script/parser";

function printEntry(entry: OptionEntry) {
  if (entry.kind === "map") {
    return ["map", print(entry.expression)];
  }
  return [entry.name, entry.value === undefined ? undefined : print(entry.value)];
}

function print(expression: Expression): string {
  switch (expression.kind) {
    case "literal":
      return typeof expression.value === "string" ? JSON.stringify(expression.value) : String(expression.value);
    case "identifier":
      return expression.name;
    case "reference":
      return `#${expression.tab}.${expression.key}`;
    case "unary":
      return `(${expression.operator}${print(expression.operand)})`;
    case "binary":
      return `(${print(expression.left)} ${expression.operator} ${print(expression.right)})`;
    case "conditional":
      return `(${print(expression.condition)} ? ${print(expression.consequent)} : ${print(expression.alternate)})`;
    case "call":
      return `${expression.name}(${expression.arguments.map(print).join(", ")})`;
    case "map":
      return `{${expression.entries.map((entry) => `${entry.key}: ${print(entry.value)}`).join(", ")}}`;
    case "access":
      return `${print(expression.target)}[${print(expression.key)}]`;
    case "lookup":
      return `#table.${expression.table}${expression.column === undefined ? "" : `.${expression.column.name}`}[${expression.keyColumn === undefined ? "" : `${expression.keyColumn.name}: `}${print(expression.key)}]`;
    case "template":
      return `template(${expression.template.parts.map((part) => (part.kind === "text" ? JSON.stringify(part.text) : part.kind === "expression" ? print(part.expression) : part.kind)).join(", ")})`;
  }
}

function parsed(source: string) {
  const result = parseExpression(source);
  if (!result.ok) {
    throw new Error(`Unexpected error ${result.error.code}`);
  }
  return print(result.value);
}

function parseError(source: string) {
  const result = parseExpression(source);
  if (result.ok) {
    throw new Error("Expected a parse error");
  }
  return result.error;
}

describe("parseExpression", () => {
  it.each([
    ["1 + 2 * 3", "(1 + (2 * 3))"],
    ["(1 + 2) * 3", "((1 + 2) * 3)"],
    ["10 - 4 - 3", "((10 - 4) - 3)"],
    ["-a * b", "((-a) * b)"],
    ["!a == b", "((!a) == b)"],
    ["a < b == c >= d", "((a < b) == (c >= d))"],
    ["a || b && c", "(a || (b && c))"],
    ["a || b ? 1 : 2", "((a || b) ? 1 : 2)"],
    ["a ? b : c ? d : e", "(a ? b : (c ? d : e))"],
    ["a ? b ? 1 : 2 : 3", "(a ? (b ? 1 : 2) : 3)"],
    ["has_discount ? subtotal - 5 : subtotal", "(has_discount ? (subtotal - 5) : subtotal)"],
    ["floor((price - 10) / 3)", "floor(((price - 10) / 3))"],
    ['max(1, a, "x")', 'max(1, a, "x")'],
    ["now()", "now()"],
    ["#color.red == #color.true", "(#color.red == #color.true)"],
    ["hp < 5 ? #color.red : #color.primary", "((hp < 5) ? #color.red : #color.primary)"],
    ["{color: #color.red}.true", '{color: #color.red}["true"]'],
    ["{}", "{}"],
    ['{s: "Small", m, "two words": 1 + 2,}', '{s: "Small", m: "m", two words: (1 + 2)}'],
    ["{a: {b: x}}", "{a: {b: x}}"],
    ["sizes.s", 'sizes["s"]'],
    ["sizes[key].label", 'sizes[key]["label"]'],
    ["-a.b * 2", '((-a["b"]) * 2)'],
    ["{a: 1}.a == 1", '({a: 1}["a"] == 1)'],
    ["floor(x).y", 'floor(x)["y"]'],
  ])("parses %s", (source, expected) => {
    expect(parsed(source)).toBe(expected);
  });

  it("tracks spans across the whole expression", () => {
    const result = parseExpression("  a + floor(b) ", 5);
    expect(result.ok && result.value.span).toEqual({ start: 7, end: 19 });
  });

  it.each([
    ["", "unexpectedEnd"],
    ["1 +", "unexpectedEnd"],
    ["(1 + 2", "unexpectedEnd"],
    ["1 2", "unexpectedToken"],
    ["a ? b", "unexpectedEnd"],
    ["* 2", "unexpectedToken"],
    ["floor(1,)", "unexpectedToken"],
    ["a = 1", "unexpectedToken"],
    ["{a b}", "unexpectedToken"],
    ["{1: 2}", "unexpectedToken"],
    ["{true}", "unexpectedToken"],
    ["{a: 1", "unexpectedEnd"],
    ["{,}", "unexpectedToken"],
    ["a.", "unexpectedEnd"],
    ["a.1", "unexpectedToken"],
    ['a."b"', "unexpectedToken"],
    ["a[1", "unexpectedEnd"],
  ])("rejects %j with %s", (source, code) => {
    expect(parseError(source).code).toBe(code);
  });

  it("rejects a key listed twice in a map, also when quoted", () => {
    expect(parseError('{a: 1, "a": 2}')).toMatchObject({ code: "duplicateKey", params: { key: "a" }, span: { start: 7, end: 10 } });
  });

  it("gives shorthand entries the key as a string at the position of the key", () => {
    const result = parseExpression("{ m }");
    expect(result.ok && result.value).toMatchObject({
      kind: "map",
      span: { start: 0, end: 5 },
      entries: [{ key: "m", keySpan: { start: 2, end: 3 }, value: { kind: "literal", value: "m", span: { start: 2, end: 3 } } }],
    });
  });

  it("points at the unexpected token", () => {
    expect(parseError("1 + )")).toMatchObject({ code: "unexpectedToken", params: { token: ")" }, span: { start: 4, end: 5 } });
  });
});

describe("parseDeclaration", () => {
  it("parses a name and an expression", () => {
    const result = parseDeclaration(" items = 3 ", 2);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe("items");
      expect(result.value.nameSpan).toEqual({ start: 3, end: 8 });
      expect(print(result.value.expression)).toBe("3");
    }
  });

  it.each(["3", "items", "items == 3", "1 = 2", "true = 1"])("rejects %j", (source) => {
    const result = parseDeclaration(source);
    expect(result.ok).toBe(false);
  });

  it("reports malformed declarations as invalid declarations", () => {
    const result = parseDeclaration("items 3");
    expect(!result.ok && result.error.code).toBe("invalidDeclaration");
  });

  it("has no options without a semicolon", () => {
    const result = parseDeclaration("items = 3");
    expect(result.ok && result.value.options).toBeUndefined();
  });

  it("parses options after a semicolon as names with optional expressions", () => {
    const result = parseDeclaration('amount = 3; min: 0, max: limit * 2, buttons, "two words": "x",');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(print(result.value.expression)).toBe("3");
      expect(result.value.options?.map(printEntry)).toEqual([
        ["min", "0"],
        ["max", "(limit * 2)"],
        ["buttons", undefined],
        ["two words", '"x"'],
      ]);
      expect(result.value.options?.[0]).toMatchObject({ nameSpan: { start: 12, end: 15 } });
    }
  });

  it("accepts an empty option list", () => {
    const result = parseDeclaration("amount = 3;");
    expect(result.ok && result.value.options).toEqual([]);
  });

  it("parses conditional option values up to the next comma", () => {
    const result = parseDeclaration("amount = 3; max: big ? 10 : 5, step: 1");
    expect(result.ok && result.value.options?.map((option) => printEntry(option)[0])).toEqual(["max", "step"]);
  });

  it("parses a map as the value of an option", () => {
    const result = parseDeclaration('size = "m"; display: "segment", options: {s: "Small", m}');
    expect(result.ok && result.value.options?.map(printEntry)).toEqual([
      ["display", '"segment"'],
      ["options", '{s: "Small", m: "m"}'],
    ]);
  });

  it("parses entries that are no option names as option maps", () => {
    const result = parseDeclaration('label = "a"; my_tag, display: "tag", {style: s}, wide ? big : small, buttons, "quoted"');
    expect(result.ok && result.value.options?.map(printEntry)).toEqual([
      ["map", "my_tag"],
      ["display", '"tag"'],
      ["map", "{style: s}"],
      ["map", "(wide ? big : small)"],
      ["buttons", undefined],
      ["quoted", undefined],
    ]);
  });

  it("gives an option map the span of its expression", () => {
    const result = parseDeclaration("label = 1; my_tag");
    expect(result.ok && result.value.options?.[0]).toMatchObject({ kind: "map", span: { start: 11, end: 17 } });
  });

  it("rejects an option map that is no expression", () => {
    const result = parseDeclaration("amount = 3; :");
    expect(!result.ok && result.error.code).toBe("unexpectedToken");
  });

  it("parses table lookups with an optional value column and key column", () => {
    expect(parsed("#table.spell_slots.slots_2[level: level]")).toBe("#table.spell_slots.slots_2[level: level]");
    expect(parsed("#table.proficiency.bonus[level + 1]")).toBe("#table.proficiency.bonus[(level + 1)]");
    expect(parsed("#table.spell_slots[level: 5].slots_1")).toBe('#table.spell_slots[level: 5]["slots_1"]');
    expect(parsed("#table.t.v[a ? b : c]")).toBe("#table.t.v[(a ? b : c)]");
  });

  it("keeps the places of a lookup for renaming", () => {
    const source = "#table.xp.level[xp: current]";
    const result = parseExpression(source);
    if (!result.ok || result.value.kind !== "lookup") {
      throw new Error("Unexpected parse");
    }
    const text = (span: { start: number; end: number }) => source.slice(span.start, span.end);
    expect(text(result.value.keySpan)).toBe("xp");
    expect(text(result.value.tableSpan)).toBe("#table.xp");
    expect(result.value.column && text(result.value.column.span)).toBe("level");
    expect(result.value.keyColumn && text(result.value.keyColumn.span)).toBe("xp");
    expect(text(result.value.open)).toBe("[");
    expect(text(result.value.span)).toBe(source);
  });

  it("parses a table without a lookup as a reference, but rejects a column without one", () => {
    expect(parseExpression("#table.spell_slots")).toMatchObject({
      ok: true,
      value: { kind: "reference", tab: "table", key: "spell_slots", span: { start: 0, end: 18 } },
    });
    expect(parseError("#table.spell_slots.slots_1 + 1")).toMatchObject({ code: "tableNeedsLookup", span: { start: 0, end: 26 } });
  });

  it("lets compound expressions span their parentheses, but not identifiers and literals", () => {
    const source = "(a + b) * !(c > 1) && (d)";
    const parsed = parseExpression(source);
    const spanned = (expression: Expression) => source.slice(expression.span.start, expression.span.end);
    if (!parsed.ok || parsed.value.kind !== "binary" || parsed.value.left.kind !== "binary" || parsed.value.left.right.kind !== "unary") {
      throw new Error("Unexpected parse");
    }
    expect(spanned(parsed.value)).toBe(source);
    expect(spanned(parsed.value.left)).toBe("(a + b) * !(c > 1)");
    expect(spanned(parsed.value.left.right)).toBe("!(c > 1)");
    expect(spanned(parsed.value.right)).toBe("d");
  });
});
