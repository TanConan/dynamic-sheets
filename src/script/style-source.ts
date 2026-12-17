import type { Expression, Span } from "@/script/ast";
import { withMapEntry, type MapLiteral } from "@/script/map-literal";
import { parseExpressionField } from "@/script/template";
import type { Result } from "@/script/errors";
import { STYLE_TAB, type Value } from "@/script/values";

export interface StyleSource {
  base: string | undefined;
  entries: MapLiteral;
  entriesSource: string;
}

const EMPTY_STYLE = "{}";

type StyleReference = Extract<Expression, { kind: "reference" }>;

export function parseStyleSource(source: string): StyleSource | undefined {
  if (source.trim() === "") {
    return { base: undefined, entries: new Map(), entriesSource: "" };
  }
  const parsed = parseExpressionField(source);
  if (!parsed.ok) {
    return undefined;
  }
  const expression = parsed.value;
  if (isStyleReference(expression)) {
    return { base: expression.key, entries: new Map(), entriesSource: "" };
  }
  if (expression.kind === "map") {
    return { base: undefined, entries: entriesOf(expression), entriesSource: sliceOf(source, expression.span) };
  }
  if (expression.kind === "binary" && expression.operator === "+" && isStyleReference(expression.left) && expression.right.kind === "map") {
    return { base: expression.left.key, entries: entriesOf(expression.right), entriesSource: sliceOf(source, expression.right.span) };
  }
  return undefined;
}

export function parseNamedStyle(source: string): Result<Expression> {
  return parseExpressionField(source.trim() === "" ? EMPTY_STYLE : source);
}

export function styleSourceText(base: string | undefined, entriesSource: string): string {
  return [base === undefined ? "" : `#${STYLE_TAB}.${base}`, entriesSource].filter((part) => part !== "").join(" + ");
}

export function withStyleEntry(source: string, name: string, value: Value | undefined): string {
  const parsed = parseStyleSource(source);
  return parsed === undefined ? source : styleSourceText(parsed.base, withMapEntry(parsed.entriesSource, name, value));
}

export function withStyleBase(source: string, base: string | undefined): string {
  const parsed = parseStyleSource(source);
  return parsed === undefined ? source : styleSourceText(base, parsed.entries.size === 0 ? "" : parsed.entriesSource);
}

function isStyleReference(expression: Expression): expression is StyleReference {
  return expression.kind === "reference" && expression.tab === STYLE_TAB;
}

function entriesOf(expression: Extract<Expression, { kind: "map" }>): MapLiteral {
  return new Map(expression.entries.map((entry) => [entry.key, entry.value]));
}

function sliceOf(source: string, span: Span) {
  return source.slice(span.start, span.end);
}
