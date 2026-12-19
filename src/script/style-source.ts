import type { Expression, Span } from "@/script/ast";
import { withMapEntry, type MapLiteral } from "@/script/map-literal";
import { parseExpressionField } from "@/script/template";
import type { Result } from "@/script/errors";
import { STYLE_TAB, type Value } from "@/script/values";

export interface StyleSource {
  references: readonly string[];
  entries: MapLiteral;
  entriesSource: string;
}

const EMPTY_STYLE = "{}";

type StyleReference = Extract<Expression, { kind: "reference" }>;

export function parseStyleSource(source: string): StyleSource | undefined {
  if (source.trim() === "") {
    return { references: [], entries: new Map(), entriesSource: "" };
  }
  const parsed = parseExpressionField(source);
  if (!parsed.ok) {
    return undefined;
  }
  const operands = operandsOf(parsed.value);
  const last = operands.at(-1);
  const map = last?.kind === "map" ? last : undefined;
  const referenced = map === undefined ? operands : operands.slice(0, -1);
  if (!referenced.every(isStyleReference)) {
    return undefined;
  }
  return {
    references: referenced.map((reference) => reference.key),
    entries: map === undefined ? new Map() : entriesOf(map),
    entriesSource: map === undefined ? "" : sliceOf(source, map.span),
  };
}

export function parseNamedStyle(source: string): Result<Expression> {
  return parseExpressionField(source.trim() === "" ? EMPTY_STYLE : source);
}

export function styleSourceText(references: readonly string[], entriesSource: string): string {
  return [...references.map((key) => `#${STYLE_TAB}.${key}`), entriesSource].filter((part) => part !== "").join(" + ");
}

export function withStyleEntry(source: string, name: string, value: Value | undefined): string {
  const parsed = parseStyleSource(source);
  return parsed === undefined ? source : styleSourceText(parsed.references, withMapEntry(parsed.entriesSource, name, value));
}

export function withStyleReference(source: string, key: string, included: boolean): string {
  const parsed = parseStyleSource(source);
  if (parsed === undefined) {
    return source;
  }
  const others = parsed.references.filter((reference) => reference !== key);
  return styleSourceText(included ? [...others, key] : others, parsed.entries.size === 0 ? "" : parsed.entriesSource);
}

export function withStyleReferences(source: string, references: readonly string[]): string {
  const parsed = parseStyleSource(source);
  return parsed === undefined ? source : styleSourceText(references, parsed.entries.size === 0 ? "" : parsed.entriesSource);
}

function operandsOf(expression: Expression): Expression[] {
  return expression.kind === "binary" && expression.operator === "+" ? [...operandsOf(expression.left), ...operandsOf(expression.right)] : [expression];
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
