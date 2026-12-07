import { isValidIdentifier } from "@/script/identifiers";

export const REFERENCE_TABS = ["color", "icon"] as const;

export type ReferenceTab = (typeof REFERENCE_TABS)[number];

export interface ReferenceValue {
  readonly tab: ReferenceTab;
  readonly key: string;
}

export type MapValue = ReadonlyMap<string, Value>;

export type StringPart = string | ReferenceValue;

export interface RichString {
  readonly parts: readonly StringPart[];
}

export type Value = number | string | boolean | MapValue | ReferenceValue | RichString;

export type ValueType = "number" | "string" | "boolean" | "map" | ReferenceTab;

const ESCAPED_CHARACTERS: Record<string, string> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\t": "\\t" };

export function isReferenceTab(tab: string): tab is ReferenceTab {
  return (REFERENCE_TABS as readonly string[]).includes(tab);
}

export function referenceValue(tab: ReferenceTab, key: string): ReferenceValue {
  return Object.freeze({ tab, key });
}

export function isMapValue(value: Value): value is MapValue {
  return value instanceof Map;
}

export function isReferenceValue(value: Value): value is ReferenceValue {
  return typeof value === "object" && !isMapValue(value) && "tab" in value;
}

export function isRichString(value: Value): value is RichString {
  return typeof value === "object" && !isMapValue(value) && "parts" in value;
}

export function isStringValue(value: Value): value is string | RichString {
  return typeof value === "string" || isRichString(value);
}

export function typeOf(value: Value): ValueType {
  if (isMapValue(value)) {
    return "map";
  }
  if (isRichString(value)) {
    return "string";
  }
  return isReferenceValue(value) ? value.tab : (typeof value as "number" | "string" | "boolean");
}

export function concatenate(left: Value, right: Value): Value {
  const parts: StringPart[] = [];
  for (const part of [...stringParts(left), ...stringParts(right)]) {
    const last = parts.at(-1);
    if (typeof part === "string" && typeof last === "string") {
      parts[parts.length - 1] = last + part;
    } else if (part !== "") {
      parts.push(part);
    }
  }
  return parts.every((part) => typeof part === "string") ? parts.join("") : Object.freeze({ parts: Object.freeze(parts) });
}

export function stringParts(value: Value): readonly StringPart[] {
  if (isRichString(value)) {
    return value.parts;
  }
  return isReferenceValue(value) ? [value] : [formatValue(value)];
}

export function referenceIn(value: Value): ReferenceValue | undefined {
  if (isRichString(value)) {
    return value.parts.find((part) => typeof part !== "string");
  }
  return isReferenceValue(value) ? value : undefined;
}

export function referenceLiteral({ tab, key }: ReferenceValue) {
  return `#${tab}.${key}`;
}

export function formatValue(value: Value): string {
  if (isMapValue(value)) {
    return mapLiteral(value, (entry) => (isStringValue(entry) ? sourceLiteral(entry) : formatValue(entry)));
  }
  if (isReferenceValue(value)) {
    return referenceLiteral(value);
  }
  if (isRichString(value)) {
    return value.parts.map((part) => (typeof part === "string" ? part : referenceLiteral(part))).join("");
  }
  return typeof value === "number" ? formatNumber(value) : String(value);
}

export function sourceLiteral(value: Value): string {
  if (isMapValue(value)) {
    return mapLiteral(value, sourceLiteral);
  }
  if (isReferenceValue(value)) {
    return referenceLiteral(value);
  }
  if (isRichString(value)) {
    return value.parts.map((part) => (typeof part === "string" ? stringLiteral(part) : referenceLiteral(part))).join(" + ");
  }
  return typeof value === "string" ? stringLiteral(value) : String(value);
}

export function valuesEqual(a: Value, b: Value): boolean {
  if (isMapValue(a) && isMapValue(b)) {
    return a.size === b.size && [...a].every(([key, value]) => b.has(key) && valuesEqual(value, b.get(key) as Value));
  }
  if (isReferenceValue(a) && isReferenceValue(b)) {
    return a.tab === b.tab && a.key === b.key;
  }
  if (isRichString(a) && isRichString(b)) {
    return a.parts.length === b.parts.length && a.parts.every((part, index) => valuesEqual(part, b.parts[index] as StringPart));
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
