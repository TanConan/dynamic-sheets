import { describe, expect, it } from "vitest";

import { failure, scriptError, success } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { scopeOf } from "@/script/test-scope";
import { parseExpression } from "@/script/parser";
import { presentedPart, type Value } from "@/script/values";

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

  it("merges two maps, the right side winning, by top-level key", () => {
    expect(valueOf("{a: 1, b: {c: 1}} + {b: {d: 2}, e: 3}")).toEqual(
      new Map<string, Value>([
        ["a", 1],
        ["b", new Map([["d", 2]])],
        ["e", 3],
      ]),
    );
    expect(valueOf("{} + {}")).toEqual(new Map());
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

describe("resource references", () => {
  it("evaluates known references to values that compare by tab and key", () => {
    expect(valueOf("#color.red")).toEqual({ tab: "color", key: "red" });
    expect(valueOf("#color.red == #color.red")).toBe(true);
    expect(valueOf("#color.red != #color.blue")).toBe(true);
    expect(valueOf("true ? #color.red : #color.blue")).toEqual({ tab: "color", key: "red" });
  });

  it("evaluates named styles to their map and reports broken and unknown ones", () => {
    const scope: Scope = {
      ...scopeOf({}),
      styleOf: (key) => (key === "card" ? success(new Map([["padding", 3]])) : key === "broken" ? failure(scriptError("divisionByZero", {})) : undefined),
    };
    expect(valueOf("#style.card + {borderWidth: 1}", scope)).toEqual(
      new Map([
        ["padding", 3],
        ["borderWidth", 1],
      ]),
    );
    expect(errorOf("#style.broken", scope)).toMatchObject({ code: "styleHasErrors", params: { key: "broken" }, span: { start: 0, end: 13 } });
    expect(errorOf("#style.missing", scope)).toMatchObject({ code: "unknownResource", params: { tab: "style", key: "missing" } });
  });

  it("reports unknown tabs and keys at their position", () => {
    expect(errorOf("#colour.red")).toMatchObject({ code: "unknownResourceTab", params: { tab: "colour" }, span: { start: 0, end: 7 } });
    expect(errorOf("#color.crimson")).toMatchObject({ code: "unknownResource", params: { tab: "color", key: "crimson" } });
  });

  it("concatenates colors with strings and other values into a string with references", () => {
    const red = { tab: "color", key: "red" };
    const blue = { tab: "color", key: "blue" };
    expect(valueOf('#color.red + " Red!"')).toEqual({ parts: [red, " Red!"] });
    expect(valueOf('"a" + #color.red + "b" + "c"')).toEqual({ parts: ["a", red, "bc"] });
    expect(valueOf("#color.red + #color.blue")).toEqual({ parts: [red, blue] });
    expect(valueOf("3 + #color.red")).toEqual({ parts: ["3", red] });
    expect(valueOf('#color.red + ""')).toEqual({ parts: [red] });
    expect(valueOf('(#color.red + "x") + (1 + 2)')).toEqual({ parts: [red, "x3"] });
  });

  it("compares strings with references part by part", () => {
    expect(valueOf('#color.red + "x" == #color.red + "x"')).toBe(true);
    expect(valueOf('#color.red + "x" == #color.blue + "x"')).toBe(false);
    expect(valueOf('#color.red + "x" == "x"')).toBe(false);
  });

  it("does not use text with markup as a key", () => {
    const marked = { parts: [presentedPart({ content: ["a"], style: { fontWeight: "bold" } })] };
    expect(errorOf("{a: 1}[name]", scopeOf({ name: marked }))).toMatchObject({ code: "markupAsKey" });
  });

  it("does not use a string with a reference as a key", () => {
    expect(errorOf('{a: 1}[#color.red + "a"]')).toMatchObject({ code: "referenceAsText", params: { reference: "#color.red" } });
    expect(errorOf("{a: 1}[#icon.heart]")).toMatchObject({ code: "referenceAsText", params: { reference: "#icon.heart" } });
  });

  it("keeps images whole: comparable and selectable, never joined with other values", () => {
    const portrait = { tab: "image", key: "portrait" };
    expect(valueOf("#image.portrait")).toEqual(portrait);
    expect(valueOf("#image.portrait == #image.portrait")).toBe(true);
    expect(valueOf("false ? #image.map : #image.portrait")).toEqual(portrait);
    expect(valueOf("{a: #image.portrait}.a")).toEqual(portrait);
    expect(errorOf('#image.portrait + " Hero"')).toMatchObject({ code: "imageNotJoinable" });
    expect(errorOf('"Hero " + #image.portrait')).toMatchObject({ code: "imageNotJoinable" });
  });

  it("evaluates a table without a lookup as a table value that is never joined", () => {
    const proficiency = { tab: "table", key: "proficiency" };
    expect(valueOf("#table.proficiency")).toEqual(proficiency);
    expect(valueOf("#table.proficiency == #table.proficiency")).toBe(true);
    expect(valueOf("true ? #table.proficiency : 1")).toEqual(proficiency);
    expect(errorOf('#table.proficiency + " rows"')).toMatchObject({ code: "tableNotJoinable" });
    expect(errorOf('"Rows: ${#table.proficiency}" + "!"')).toMatchObject({ code: "tableNotJoinable" });
    expect(errorOf("#table.missing")).toMatchObject({ code: "unknownResource", params: { tab: "table", key: "missing" } });
  });

  it("evaluates icons like colors, as a type of their own", () => {
    const heart = { tab: "icon", key: "heart" };
    expect(valueOf("#icon.heart")).toEqual(heart);
    expect(valueOf('#icon.heart + " Heal"')).toEqual({ parts: [heart, " Heal"] });
    expect(valueOf("true ? #icon.heart : #icon.sword")).toEqual(heart);
    expect(valueOf("#icon.heart == #icon.sword")).toBe(false);
    expect(valueOf("#icon.heart == #color.red")).toBe(false);
    expect(errorOf("#icon.nope")).toMatchObject({ code: "unknownResource", params: { tab: "icon", key: "nope" } });
  });

  describe("table lookups", () => {
    it("finds the first row whose key matches exactly", () => {
      expect(valueOf('#table.classes.hit_die["Fighter"]')).toBe(10);
      expect(valueOf('#table.classes.hit_die[name: "Wizard"]')).toBe(6);
      expect(valueOf("#table.classes.name[hit_die: 6]")).toBe("Wizard");
      expect(valueOf("#table.classes.name[icon: #icon.heart]")).toBe("Rogue");
      expect(valueOf('#table.classes.icon["Fighter"]')).toEqual({ tab: "icon", key: "sword" });
    });

    it("compares exactly like ==", () => {
      expect(errorOf('#table.classes.hit_die["fighter"]')).toMatchObject({ code: "noTableRow", params: { table: "classes", value: '"fighter"' } });
      expect(errorOf('#table.classes.name[hit_die: "6"]')).toMatchObject({ code: "noTableRow" });
    });

    it("takes the row with the largest key up to the value for threshold tables, whatever their order", () => {
      expect(valueOf("#table.proficiency.bonus[1]")).toBe(2);
      expect(valueOf("#table.proficiency.bonus[4]")).toBe(2);
      expect(valueOf("#table.proficiency.bonus[level: 7]")).toBe(3);
      expect(valueOf("#table.proficiency.bonus[20]")).toBe(4);
      expect(errorOf("#table.proficiency.bonus[0]")).toMatchObject({ code: "noTableRow", params: { value: "0" } });
    });

    it("needs a number column and a number value for threshold matching", () => {
      expect(errorOf('#table.proficiency.bonus["5"]')).toMatchObject({ code: "typeMismatch", params: { expected: "number", actual: "string" } });
    });

    it("returns the whole row as a map without its empty cells", () => {
      expect(valueOf('#table.classes["Rogue"]')).toEqual(
        new Map<string, Value>([
          ["name", "Rogue"],
          ["icon", { tab: "icon", key: "heart" }],
          ["caster", false],
        ]),
      );
      expect(valueOf("#table.proficiency[level: 5].bonus")).toBe(3);
      expect(errorOf('#table.classes["Rogue"].hit_die')).toMatchObject({ code: "unknownKey", params: { key: "hit_die" } });
    });

    it("reports empty cells, unknown columns, tables and resources", () => {
      expect(errorOf('#table.classes.hit_die["Rogue"]')).toMatchObject({ code: "emptyTableCell", params: { table: "classes", column: "hit_die" } });
      expect(errorOf('#table.classes.level["Rogue"]')).toMatchObject({ code: "unknownTableColumn", params: { table: "classes", column: "level" } });
      expect(errorOf('#table.classes.name[level: "Rogue"]')).toMatchObject({ code: "unknownTableColumn", params: { column: "level" } });
      expect(errorOf("#table.nope.value[1]")).toMatchObject({ code: "unknownResource", params: { tab: "table", key: "nope" }, span: { start: 0, end: 11 } });
      expect(errorOf('#table.classes.icon["Wizard"]')).toMatchObject({ code: "unknownResource", params: { tab: "icon", key: "staff" } });
      expect(errorOf("#table.empty[1]")).toMatchObject({ code: "noTableRow" });
    });

    it("lists the table tab for unknown tabs", () => {
      expect(errorOf("#tabel.x")).toMatchObject({ code: "unknownResourceTab", params: { tabs: "#color, #icon, #image, #table, #style" } });
    });
  });
});
