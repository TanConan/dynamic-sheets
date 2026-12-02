import { isValidIdentifier } from "@/script/identifiers";

export type MapValue = ReadonlyMap<string, Value>;

export type Value = number | string | boolean | MapValue;

export type ValueType = "number" | "string" | "boolean" | "map";

const ESCAPED_CHARACTERS: Record<string, string> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\t": "\\t" };

export function isMapValue(value: Value): value is MapValue {
  return value instanceof Map;
}

export function typeOf(value: Value): ValueType {
  return isMapValue(value) ? "map" : (typeof value as Exclude<ValueType, "map">);
}

export function formatValue(value: Value): string {
  if (isMapValue(value)) {
    return mapLiteral(value, (entry) => (typeof entry === "string" ? stringLiteral(entry) : formatValue(entry)));
  }
  return typeof value === "number" ? formatNumber(value) : String(value);
}

export function sourceLiteral(value: Value): string {
  if (isMapValue(value)) {
    return mapLiteral(value, sourceLiteral);
  }
  return typeof value === "string" ? stringLiteral(value) : String(value);
}

export function valuesEqual(a: Value, b: Value): boolean {
  if (isMapValue(a) && isMapValue(b)) {
    return a.size === b.size && [...a].every(([key, value]) => b.has(key) && valuesEqual(value, b.get(key) as Value));
  }
  return a === b;
}

function mapLiteral(map: MapValue, formatEntry: (value: Value) => string) {
  const entries = [...map].map(([key, value]) => `${isValidIdentifier(key) ? key : stringLiteral(key)}: ${formatEntry(value)}`);
  return `{${entries.join(", ")}}`;
}

function stringLiteral(value: string) {
  return `"${value.replace(/[\\"\n\t]/g, (char) => ESCAPED_CHARACTERS[char] ?? char)}"`;
}

function formatNumber(value: number) {
  const rounded = Number(value.toFixed(2));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}
