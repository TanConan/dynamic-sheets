import type { Expression, Span } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { isMapValue, sourceLiteral, typeOf, type ReferenceValue, type Value, type ValueType } from "@/script/values";

export type StylePlace = "element" | "value";

export const FONT_WEIGHTS = ["regular", "bold"] as const;
export const FONT_STYLES = ["normal", "italic"] as const;
export const TEXT_ALIGNS = ["start", "center", "end"] as const;
export const BORDER_STYLES = ["solid", "dashed", "dotted", "double"] as const;

export type FontWeight = (typeof FONT_WEIGHTS)[number];
export type FontStyle = (typeof FONT_STYLES)[number];
export type TextAlign = (typeof TEXT_ALIGNS)[number];
export type BorderStyle = (typeof BORDER_STYLES)[number];

export interface ValueStyle {
  color?: ReferenceValue;
  background?: ReferenceValue;
  fontSize?: number;
  fontWeight?: FontWeight;
  fontStyle?: FontStyle;
  textAlign?: TextAlign;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  borderColor?: ReferenceValue;
  borderRadius?: number;
  boxBackground?: ReferenceValue;
  padding?: number;
  arrowStart?: boolean;
  arrowEnd?: boolean;
}

interface StyleProperty {
  type: ValueType;
  values?: readonly string[];
  length?: true;
  places: readonly StylePlace[];
}

export const STYLE_PROPERTIES: Readonly<Record<keyof ValueStyle, StyleProperty>> = {
  color: { type: "color", places: ["element", "value"] },
  background: { type: "color", places: ["element", "value"] },
  fontSize: { type: "number", places: ["element", "value"] },
  fontWeight: { type: "string", values: FONT_WEIGHTS, places: ["element", "value"] },
  fontStyle: { type: "string", values: FONT_STYLES, places: ["element", "value"] },
  textAlign: { type: "string", values: TEXT_ALIGNS, places: ["element"] },
  borderWidth: { type: "number", length: true, places: ["element"] },
  borderStyle: { type: "string", values: BORDER_STYLES, places: ["element"] },
  borderColor: { type: "color", places: ["element"] },
  borderRadius: { type: "number", length: true, places: ["element"] },
  boxBackground: { type: "color", places: ["element"] },
  padding: { type: "number", length: true, places: ["element"] },
  arrowStart: { type: "boolean", places: ["element"] },
  arrowEnd: { type: "boolean", places: ["element"] },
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
  return result.ok ? styleOfValue(result.value, place, expression.span, entrySpans(expression)) : result;
}

export function styleOfValue(value: Value, place: StylePlace, span: Span, spans: ReadonlyMap<string, EntrySpans> = new Map()): Result<ValueStyle> {
  if (!isMapValue(value)) {
    return failure(scriptError("expectedType", { expected: "map", actual: typeOf(value) }, span));
  }
  const style: ValueStyle = {};
  for (const [name, entry] of value) {
    const entrySpan = spans.get(name);
    const error = propertyError(name, entry, place, entrySpan?.key ?? span, entrySpan?.value ?? span);
    if (error !== undefined) {
      return failure(error);
    }
    Object.assign(style, { [name]: entry });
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
  if (property.length === true && (value as number) < 0) {
    return scriptError("negativeLength", { name }, valueSpan);
  }
  return undefined;
}

export interface EntrySpans {
  key: Span;
  value: Span;
}

export function entrySpans(expression: Expression): Map<string, EntrySpans> {
  if (expression.kind === "binary" && expression.operator === "+") {
    return new Map([...entrySpans(expression.left), ...entrySpans(expression.right)]);
  }
  return expression.kind === "map" ? new Map(expression.entries.map((entry) => [entry.key, { key: entry.keySpan, value: entry.value.span }])) : new Map();
}
