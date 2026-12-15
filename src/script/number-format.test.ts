import { afterEach, describe, expect, it } from "vitest";

import { formatNumber, numberParts, setNumberLocale } from "@/script/number-format";
import { scopeOf } from "@/script/test-scope";
import { parseTemplate, renderTemplate, renderTemplateToValue } from "@/script/template";
import { referenceValue, type Value } from "@/script/values";

const heart = referenceValue("icon", "heart");

function rendered(source: string, values: Record<string, Value> = {}) {
  return renderTemplate(parseTemplate(source, { allowDeclarations: true }), scopeOf(values));
}

function renderedValue(source: string, values: Record<string, Value> = {}) {
  const result = renderTemplateToValue(parseTemplate(source, { allowDeclarations: true }), scopeOf(values));
  return result.ok ? result.value : result.error.code;
}

function errorCodes(source: string, values: Record<string, Value> = {}) {
  return rendered(source, values).flatMap((part) =>
    part.kind === "error" ? [part.error.code] : part.kind === "value" ? (part.errors ?? []).map((error) => error.code) : [],
  );
}

function syntaxError(source: string) {
  const [part] = parseTemplate(source, { allowDeclarations: true }).parts;
  return part?.kind === "invalid" ? part.error.code : undefined;
}

describe("formatNumber", () => {
  afterEach(() => {
    setNumberLocale("en");
  });

  it("renders at most 2 fraction digits without options", () => {
    expect(formatNumber(3.14159)).toBe("3.14");
    expect(formatNumber(2.5)).toBe("2.5");
    expect(formatNumber(12500)).toBe("12500");
    expect(formatNumber(-0.001)).toBe("0");
  });

  it("applies decimals, sign and grouping", () => {
    expect(formatNumber(3.5, { decimals: 2 })).toBe("3.50");
    expect(formatNumber(2.5, { decimals: 0 })).toBe("3");
    expect(formatNumber(3, { sign: true })).toBe("+3");
    expect(formatNumber(0, { sign: true })).toBe("+0");
    expect(formatNumber(-1, { sign: true })).toBe("-1");
    expect(formatNumber(-0.001, { sign: true })).toBe("+0");
    expect(formatNumber(12500, { grouping: true })).toBe("12,500");
    expect(formatNumber(1234.5, { grouping: true, decimals: 2, sign: true })).toBe("+1,234.50");
  });

  it("follows the locale", () => {
    setNumberLocale("de");
    expect(formatNumber(1234.5, { grouping: true })).toBe("1.234,5");
  });

  it("adds the unit after a no-break space", () => {
    expect(numberParts(3.5, { unit: ["kg"] })).toEqual(["3.5", " ", "kg"]);
    expect(numberParts(12, { unit: [heart] })).toEqual(["12", " ", heart]);
    expect(numberParts(12, {})).toEqual(["12"]);
  });
});

describe("number format options", () => {
  it("formats rendered values", () => {
    expect(renderedValue("${gold; decimals: 0}", { gold: 12.4 })).toBe("12");
    expect(renderedValue("${weight; decimals: 2}", { weight: 3.5 })).toBe("3.50");
    expect(renderedValue("${bonus; sign}", { bonus: 3 })).toBe("+3");
    expect(renderedValue("${bonus; sign: false}", { bonus: 3 })).toBe("3");
    expect(renderedValue("${gold; grouping}", { gold: 12500 })).toBe("12,500");
    expect(renderedValue('${weight; unit: "kg"}', { weight: 3.5 })).toBe("3.5 kg");
    expect(renderedValue("${gold; grouping, unit: #icon.heart}", { gold: 12500 })).toEqual({ parts: ["12,500 ", heart] });
    expect(renderedValue('${gold; unit: #icon.heart + " gp"}', { gold: 3 })).toEqual({ parts: ["3 ", heart, " gp"] });
  });

  it("keeps the value a number for everything but its rendering", () => {
    expect(renderedValue("@{bonus = 3; sign} ${bonus * 2}", { bonus: 3 })).toBe("+3 6");
  });

  it("formats tags and inline number controls", () => {
    expect(rendered('${bonus; display: "tag", sign}', { bonus: 2 })).toMatchObject([{ kind: "value", value: "+2", tag: true }]);
    expect(rendered("@{gold = 12500; grouping, unit: #icon.heart}", { gold: 12500 })).toMatchObject([
      { kind: "value", control: { kind: "number", value: 12500, format: { grouping: true, unit: [heart] } } },
    ]);
    expect(renderedValue("@{gold = 12500; grouping, unit: #icon.heart}", { gold: 12500 })).toEqual({ parts: ["12,500 ", heart] });
  });

  it("reports invalid options", () => {
    expect(errorCodes("${gold; decimals: 11}", { gold: 1 })).toEqual(["invalidDecimals"]);
    expect(errorCodes("${gold; decimals: 1.5}", { gold: 1 })).toEqual(["invalidDecimals"]);
    expect(errorCodes("${gold; decimals: -1}", { gold: 1 })).toEqual(["invalidDecimals"]);
    expect(errorCodes('${gold; decimals: "2"}', { gold: 1 })).toEqual(["expectedType"]);
    expect(errorCodes("${gold; unit: {a: 1}}", { gold: 1 })).toEqual(["expectedType"]);
    expect(errorCodes("${gold; unit: #image.map}", { gold: 1 })).toEqual(["imageNotJoinable"]);
    expect(errorCodes("${name; decimals: 2}", { name: "Ann" })).toEqual(["optionNotForType"]);
    expect(errorCodes('${name; display: "tag", sign}', { name: "Ann" })).toEqual(["optionNotForType"]);
    expect(syntaxError("@{gift = true; decimals: 2}")).toBe("unknownOption");
  });
});
