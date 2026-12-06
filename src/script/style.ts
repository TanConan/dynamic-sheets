import type { Expression, Span } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { isMapValue, sourceLiteral, typeOf, type ReferenceValue, type Value, type ValueType } from "@/script/values";

export type StylePlace = "element" | "value";

export const FONT_WEIGHTS = ["regular", "bold"] as const;
export const TEXT_ALIGNS = ["start", "center", "end"] as const;

export type FontWeight = (typeof FONT_WEIGHTS)[number];
export type TextAlign = (typeof TEXT_ALIGNS)[number];

export interface ValueStyle {
  color?: ReferenceValue;
  fontSize?: number;
  fontWeight?: FontWeight;
  textAlign?: TextAlign;
}

interface StyleProperty {
  type: ValueType;
  values?: readonly string[];
  places: readonly StylePlace[];
}

export const STYLE_PROPERTIES: Readonly<Record<keyof ValueStyle, StyleProperty>> = {
  color: { type: "color", places: ["element", "value"] },
  fontSize: { type: "number", places: ["element", "value"] },
  fontWeight: { type: "string", values: FONT_WEIGHTS, places: ["element", "value"] },
  textAlign: { type: "string", values: TEXT_ALIGNS, places: ["element"] },
};

export type StylePropertyName = keyof ValueStyle;

export function stylePropertyNames(place: StylePlace): StylePropertyName[] {
  return (Object.keys(STYLE_PROPERTIES) as StylePropertyName[]).filter((name) => STYLE_PROPERTIES[name].places.includes(place));
}

export function isStylePropertyName(name: string): name is StylePropertyName {
  return Object.hasOwn(STYLE_PROPERTIES, name);
}

export function evaluateStyle(expression: Expression, scope: Scope, place: StylePlace): Result<ValueStyle> {
  const result = evaluateExpression(expression, scope);
  if (!result.ok) {
    return result;
  }
  if (!isMapValue(result.value)) {
    return failure(scriptError("expectedType", { expected: "map", actual: typeOf(result.value) }, expression.span));
  }
  const spans = entrySpans(expression);
  const style: ValueStyle = {};
  for (const [name, value] of result.value) {
    const span = spans.get(name);
    const error = propertyError(name, value, place, span?.key ?? expression.span, span?.value ?? expression.span);
    if (error !== undefined) {
      return failure(error);
    }
    Object.assign(style, { [name]: value });
  }
  return success(style);
}

function propertyError(name: string, value: Value, place: StylePlace, keySpan: Span, valueSpan: Span): ScriptError | undefined {
  const names = stylePropertyNames(place);
  if (!isStylePropertyName(name)) {
    return scriptError("unknownStyleProperty", { name, properties: names.join(", ") }, keySpan);
  }
  const property = STYLE_PROPERTIES[name];
  if (!property.places.includes(place)) {
    return scriptError("elementOnlyStyle", { name }, keySpan);
  }
  if (typeOf(value) !== property.type) {
    return scriptError("expectedType", { expected: property.type, actual: typeOf(value) }, valueSpan);
  }
  if (property.values !== undefined && !property.values.includes(value as string)) {
    return scriptError("invalidStyleValue", { name, values: property.values.map((allowed) => sourceLiteral(allowed)).join(", ") }, valueSpan);
  }
  if (name === "fontSize" && (value as number) <= 0) {
    return scriptError("fontSizeNotPositive", {}, valueSpan);
  }
  return undefined;
}

function entrySpans(expression: Expression): Map<string, { key: Span; value: Span }> {
  return expression.kind === "map" ? new Map(expression.entries.map((entry) => [entry.key, { key: entry.keySpan, value: entry.value.span }])) : new Map();
}
