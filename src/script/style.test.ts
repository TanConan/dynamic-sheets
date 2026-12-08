import { describe, expect, it } from "vitest";

import { parseExpression } from "@/script/parser";
import { evaluateStyle, type StylePlace } from "@/script/style";
import { scopeOf } from "@/script/test-scope";
import type { Value } from "@/script/values";

function style(source: string, place: StylePlace = "value", values: Record<string, Value> = {}) {
  const parsed = parseExpression(source);
  if (!parsed.ok) {
    throw new Error(`Unexpected parse error ${parsed.error.code}`);
  }
  return evaluateStyle(parsed.value, scopeOf(values), place);
}

describe("evaluateStyle", () => {
  it("takes the properties of any map expression", () => {
    expect(style('{color: #color.red, fontSize: 12, fontWeight: "bold"}')).toEqual({
      ok: true,
      value: { color: { tab: "color", key: "red" }, fontSize: 12, fontWeight: "bold" },
    });
    const danger = new Map<string, Value>([["color", { tab: "color", key: "red" }]]);
    expect(style("hp < 5 ? danger : {}", "value", { hp: 3, danger })).toEqual({ ok: true, value: { color: { tab: "color", key: "red" } } });
    expect(style('{textAlign: "center"}', "element")).toEqual({ ok: true, value: { textAlign: "center" } });
  });

  it("checks every property with a span inside a map literal", () => {
    expect(style("{colour: #color.red}")).toMatchObject({
      ok: false,
      error: {
        code: "unknownStyleProperty",
        params: { name: "colour", properties: "color, background, fontSize, fontWeight, fontStyle" },
        span: { start: 1, end: 7 },
      },
    });
    expect(style('{textAlign: "center"}')).toMatchObject({ ok: false, error: { code: "elementOnlyStyle", params: { name: "textAlign" } } });
    expect(style("{color: 3}")).toMatchObject({
      ok: false,
      error: { code: "expectedType", params: { expected: "color", actual: "number" }, span: { start: 8 } },
    });
    expect(style('{fontWeight: "heavy"}')).toMatchObject({ ok: false, error: { code: "invalidStyleValue", params: { values: '"regular", "bold"' } } });
    expect(style("{fontSize: 0}")).toMatchObject({ ok: false, error: { code: "fontSizeNotPositive" } });
    expect(style('{fontStyle: "oblique"}')).toMatchObject({ ok: false, error: { code: "invalidStyleValue", params: { values: '"normal", "italic"' } } });
    expect(style("{background: true}")).toMatchObject({ ok: false, error: { code: "expectedType", params: { expected: "color" } } });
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
