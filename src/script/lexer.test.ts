import { describe, expect, it } from "vitest";

import { ScriptException } from "@/script/errors";
import { tokenize } from "@/script/lexer";

function kindsAndTexts(source: string) {
  return tokenize(source).map((token) => [token.kind, token.text]);
}

function errorOf(run: () => unknown) {
  try {
    run();
  } catch (exception) {
    if (exception instanceof ScriptException) {
      return exception.error;
    }
    throw exception;
  }
  throw new Error("Expected a script error");
}

describe("tokenize", () => {
  it("tokenizes numbers, identifiers, booleans and operators", () => {
    expect(kindsAndTexts("unit_price >= 1.5 && true")).toEqual([
      ["identifier", "unit_price"],
      ["operator", ">="],
      ["number", "1.5"],
      ["operator", "&&"],
      ["boolean", "true"],
      ["end", ""],
    ]);
  });

  it("prefers the longest operator", () => {
    expect(kindsAndTexts("a==b!=c<=d")).toEqual([
      ["identifier", "a"],
      ["operator", "=="],
      ["identifier", "b"],
      ["operator", "!="],
      ["identifier", "c"],
      ["operator", "<="],
      ["identifier", "d"],
      ["end", ""],
    ]);
  });

  it("reads strings with escapes", () => {
    const [token] = tokenize(String.raw`"say \"hi\"\n\\"`);
    expect(token).toMatchObject({ kind: "string", value: 'say "hi"\n\\' });
  });

  it("applies the offset to spans", () => {
    const [first, second] = tokenize("a + b", 10);
    expect(first?.span).toEqual({ start: 10, end: 11 });
    expect(second?.span).toEqual({ start: 12, end: 13 });
  });

  it("reports unterminated strings", () => {
    expect(errorOf(() => tokenize('1 + "abc'))).toMatchObject({ code: "unterminatedString", span: { start: 4, end: 8 } });
  });

  it("tokenizes braces, brackets and dots, but keeps decimal points in numbers", () => {
    expect(tokenize("{a: m.b[1.5]}").map((token) => token.text)).toEqual(["{", "a", ":", "m", ".", "b", "[", "1.5", "]", "}", ""]);
  });

  it("reports unexpected characters", () => {
    expect(errorOf(() => tokenize("a ~ b"))).toMatchObject({ code: "unexpectedCharacter", params: { character: "~" }, span: { start: 2, end: 3 } });
  });
});
