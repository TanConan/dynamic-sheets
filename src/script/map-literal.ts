import type { Expression } from "@/script/ast";
import { isValidIdentifier } from "@/script/identifiers";
import { parseExpressionField } from "@/script/template";
import { isReferenceTab, referenceValue, sourceLiteral, type Value } from "@/script/values";

export type MapLiteral = ReadonlyMap<string, Expression>;

export function parseMapLiteral(source: string): MapLiteral | undefined {
  if (source.trim() === "") {
    return new Map();
  }
  const parsed = parseExpressionField(source);
  if (!parsed.ok || parsed.value.kind !== "map") {
    return undefined;
  }
  return new Map(parsed.value.entries.map((entry) => [entry.key, entry.value]));
}

export function literalValueOf(expression: Expression | undefined): Value | undefined {
  if (expression?.kind === "literal") {
    return expression.value;
  }
  if (expression?.kind === "unary" && expression.operator === "-" && expression.operand.kind === "literal" && typeof expression.operand.value === "number") {
    return -expression.operand.value;
  }
  if (expression?.kind === "map") {
    const entries = expression.entries.map((entry) => [entry.key, literalValueOf(entry.value)] as const);
    return entries.every((entry): entry is readonly [string, Value] => entry[1] !== undefined) ? new Map(entries) : undefined;
  }
  return expression?.kind === "reference" && isReferenceTab(expression.tab) ? referenceValue(expression.tab, expression.key) : undefined;
}

export function withMapEntry(source: string, key: string, value: Value | undefined): string {
  const parsed = parseExpressionField(source);
  const entries = parsed.ok && parsed.value.kind === "map" ? parsed.value.entries : [];
  const texts = new Map(entries.map((entry) => [entry.key, source.slice(entry.value.span.start, entry.value.span.end)]));
  if (value === undefined) {
    texts.delete(key);
  } else {
    texts.set(key, sourceLiteral(value));
  }
  return texts.size === 0 ? "" : `{${[...texts].map(([name, text]) => `${isValidIdentifier(name) ? name : sourceLiteral(name)}: ${text}`).join(", ")}}`;
}
