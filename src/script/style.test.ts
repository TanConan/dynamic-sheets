import { describe, expect, it } from "vitest";

import { parseExpression } from "@/script/parser";
import { evaluateStyle, STYLE_PROPERTY_NAMES } from "@/script/style";
import { scopeOf } from "@/script/test-scope";
import type { Value } from "@/script/values";

function style(source: string, values: Record<string, Value> = {}) {
  const parsed = parseExpression(source);
  if (!parsed.ok) {
    throw new Error(`Unexpected parse error ${parsed.error.code}`);
  }
  return evaluateStyle(parsed.value, scopeOf(values));
}

describe("evaluateStyle", () => {
  it("takes the properties of any map expression", () => {
    expect(style('{color: #color.red, fontSize: 12, fontWeight: "bold"}')).toEqual({
      ok: true,
      value: { color: { tab: "color", key: "red" }, fontSize: 12, fontWeight: "bold" },
    });
    const danger = new Map<string, Value>([["color", { tab: "color", key: "red" }]]);
    expect(style("hp < 5 ? danger : {}", { hp: 3, danger })).toEqual({ ok: true, value: { color: { tab: "color", key: "red" } } });
    expect(style('{textAlign: "center"}')).toEqual({ ok: true, value: { textAlign: "center" } });
  });

  it("checks every property with a span inside a map literal", () => {
    expect(style("{colour: #color.red}")).toMatchObject({
      ok: false,
      error: {
        code: "unknownStyleProperty",
        params: { name: "colour", properties: STYLE_PROPERTY_NAMES.join(", ") },
        span: { start: 1, end: 7 },
      },
    });
    expect(style("{color: 3}")).toMatchObject({
      ok: false,
      error: { code: "expectedType", params: { expected: "color", actual: "number" }, span: { start: 8 } },
    });
    expect(style('{fontWeight: "heavy"}')).toMatchObject({ ok: false, error: { code: "invalidStyleValue", params: { values: '"regular", "bold"' } } });
    expect(style("{fontSize: 0}")).toMatchObject({ ok: false, error: { code: "fontSizeNotPositive" } });
    expect(style('{fontStyle: "oblique"}')).toMatchObject({ ok: false, error: { code: "invalidStyleValue", params: { values: '"normal", "italic"' } } });
    expect(style("{background: true}")).toMatchObject({ ok: false, error: { code: "expectedType", params: { expected: "color" } } });
  });

  it("evaluates the block and list properties", () => {
    expect(style('{block: true, marker: "•", indent: 2, markerStart: 3, borderSides: {start, bottom}, underline: true}')).toEqual({
      ok: true,
      value: { block: true, marker: "•", indent: 2, markerStart: 3, borderSides: ["bottom", "start"], underline: true },
    });
    expect(style("{marker: #icon.sword}")).toMatchObject({ ok: true, value: { marker: { tab: "icon", key: "sword" } } });
    expect(style("{indent: 1.5}")).toMatchObject({ ok: false, error: { code: "invalidWholeNumber", params: { name: "indent", minimum: 0 } } });
    expect(style("{markerStart: 0}")).toMatchObject({ ok: false, error: { code: "invalidWholeNumber", params: { minimum: 1 } } });
    expect(style("{borderSides: {left}}")).toMatchObject({ ok: false, error: { code: "invalidStyleValue", params: { name: "borderSides" } } });
  });

  it("evaluates the markup properties", () => {
    expect(style('{fontStyle: "italic", background: #color.red}')).toEqual({
      ok: true,
      value: { fontStyle: "italic", background: { tab: "color", key: "red" } },
    });
  });

  it("requires a map and passes evaluation errors on", () => {
    expect(style("#color.red")).toMatchObject({ ok: false, error: { code: "expectedType", params: { expected: "map", actual: "color" } } });
    expect(style("{color: #color.nope}")).toMatchObject({ ok: false, error: { code: "unknownResource" } });
  });
});
