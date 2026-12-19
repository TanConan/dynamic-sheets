import type { Expression, Span } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { isMapValue, sourceLiteral, typeOf, type ReferenceValue, type Value, type ValueType } from "@/script/values";

export type StylePlace = "element" | "value";

export const FONT_WEIGHTS = ["regular", "bold"] as const;
export const FONT_STYLES = ["normal", "italic"] as const;
export const TEXT_ALIGNS = ["start", "center", "end"] as const;
export const BORDER_STYLES = ["solid", "dashed", "dotted", "double"] as const;
export const BORDER_SIDES = ["top", "end", "bottom", "start"] as const;

export type FontWeight = (typeof FONT_WEIGHTS)[number];
export type FontStyle = (typeof FONT_STYLES)[number];
export type TextAlign = (typeof TEXT_ALIGNS)[number];
export type BorderStyle = (typeof BORDER_STYLES)[number];
export type BorderSide = (typeof BORDER_SIDES)[number];

export interface ValueStyle {
  color?: ReferenceValue;
  background?: ReferenceValue;
  fontSize?: number;
  fontWeight?: FontWeight;
  fontStyle?: FontStyle;
  underline?: boolean;
  strikethrough?: boolean;
  textAlign?: TextAlign;
  block?: boolean;
  marker?: Value;
  markerStart?: number;
  indent?: number;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  borderColor?: ReferenceValue;
  borderSides?: readonly BorderSide[];
  borderRadius?: number;
  boxBackground?: ReferenceValue;
  padding?: number;
  arrowStart?: boolean;
  arrowEnd?: boolean;
}

interface StyleProperty {
  types: readonly ValueType[];
  values?: readonly string[];
  length?: true;
  whole?: { minimum: number };
}

export const STYLE_PROPERTIES: Readonly<Record<keyof ValueStyle, StyleProperty>> = {
  color: { types: ["color"] },
  background: { types: ["color"] },
  fontSize: { types: ["number"] },
  fontWeight: { types: ["string"], values: FONT_WEIGHTS },
  fontStyle: { types: ["string"], values: FONT_STYLES },
  underline: { types: ["boolean"] },
  strikethrough: { types: ["boolean"] },
  textAlign: { types: ["string"], values: TEXT_ALIGNS },
  block: { types: ["boolean"] },
  marker: { types: ["string", "icon"] },
  markerStart: { types: ["number"], whole: { minimum: 1 } },
  indent: { types: ["number"], whole: { minimum: 0 } },
  borderWidth: { types: ["number"], length: true },
  borderStyle: { types: ["string"], values: BORDER_STYLES },
  borderColor: { types: ["color"] },
  borderSides: { types: ["map"] },
  borderRadius: { types: ["number"], length: true },
  boxBackground: { types: ["color"] },
  padding: { types: ["number"], length: true },
  arrowStart: { types: ["boolean"] },
  arrowEnd: { types: ["boolean"] },
};

export type StylePropertyName = keyof ValueStyle;

export const STYLE_PROPERTY_NAMES = Object.keys(STYLE_PROPERTIES) as StylePropertyName[];

export function isStylePropertyName(name: string): name is StylePropertyName {
  return Object.hasOwn(STYLE_PROPERTIES, name);
}

export function evaluateStyle(expression: Expression, scope: Scope): Result<ValueStyle> {
  const result = evaluateExpression(expression, scope);
  return result.ok ? styleOfValue(result.value, expression.span, entrySpans(expression)) : result;
}

export function styleOfValue(value: Value, span: Span, spans: ReadonlyMap<string, EntrySpans> = new Map()): Result<ValueStyle> {
  if (!isMapValue(value)) {
    return failure(scriptError("expectedType", { expected: "map", actual: typeOf(value) }, span));
  }
  const style: ValueStyle = {};
  for (const [name, entry] of value) {
    const entrySpan = spans.get(name);
    const error = propertyError(name, entry, entrySpan?.key ?? span, entrySpan?.value ?? span);
    if (error !== undefined) {
      return failure(error);
    }
    Object.assign(style, { [name]: name === "borderSides" && isMapValue(entry) ? BORDER_SIDES.filter((side) => entry.has(side)) : entry });
  }
  return success(style);
}

function propertyError(name: string, value: Value, keySpan: Span, valueSpan: Span): ScriptError | undefined {
  if (!isStylePropertyName(name)) {
    return scriptError("unknownStyleProperty", { name, properties: STYLE_PROPERTY_NAMES.join(", ") }, keySpan);
  }
  const property = STYLE_PROPERTIES[name];
  const [expected = "string"] = property.types;
  if (!property.types.includes(typeOf(value))) {
    return scriptError("expectedType", { expected, actual: typeOf(value) }, valueSpan);
  }
  if (name === "borderSides" && isMapValue(value)) {
    const unknown = [...value.keys()].find((side) => !(BORDER_SIDES as readonly string[]).includes(side));
    return unknown === undefined ? undefined : scriptError("invalidStyleValue", { name, values: BORDER_SIDES.join(", ") }, valueSpan);
  }
  if (property.whole !== undefined && (!Number.isInteger(value) || (value as number) < property.whole.minimum)) {
    return scriptError("invalidWholeNumber", { name, minimum: property.whole.minimum }, valueSpan);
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
