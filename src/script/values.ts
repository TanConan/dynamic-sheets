import type { InlineControl } from "@/script/controls";
import type { ImageSize } from "@/script/image-size";
import { isValidIdentifier } from "@/script/identifiers";
import { flowText, isBlockStyle, layoutFlow, type FlowNode } from "@/script/flow";
import { formatNumber, numberParts } from "@/script/number-format";
import { sameData } from "@/script/same-data";
import type { ValueStyle } from "@/script/style";

export const TABLE_TAB = "table";

export const REFERENCE_TABS = ["color", "icon", "image", TABLE_TAB] as const;

export const STYLE_TAB = "style";

export const RESOURCE_REFERENCE_TABS = [...REFERENCE_TABS, STYLE_TAB] as const;

export type ReferenceTab = (typeof REFERENCE_TABS)[number];

export interface ReferenceValue {
  readonly tab: ReferenceTab;
  readonly key: string;
}

export type MapValue = ReadonlyMap<string, Value>;

export interface PresentedPart {
  readonly content: readonly StringPart[];
  readonly style?: ValueStyle;
  readonly control?: InlineControl;
  readonly tag?: true;
  readonly tooltip?: readonly StringPart[];
  readonly imageSize?: ImageSize;
}

export type StringPart = string | ReferenceValue | PresentedPart;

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

export function isPresentedPart(part: StringPart): part is PresentedPart {
  return typeof part === "object" && "content" in part;
}

export function presentedPart(part: PresentedPart): PresentedPart {
  return Object.freeze({
    ...part,
    content: Object.freeze([...part.content]),
    ...(part.tooltip === undefined ? {} : { tooltip: Object.freeze([...part.tooltip]) }),
  });
}

export function isImageReference(part: StringPart | Value): part is ReferenceValue {
  return typeof part === "object" && "tab" in part && part.tab === "image";
}

export function isTableReference(part: StringPart | Value): part is ReferenceValue {
  return typeof part === "object" && "tab" in part && part.tab === TABLE_TAB;
}

export function containsImage(value: Value): boolean {
  return containsPart(value, isImageReference);
}

export function containsTable(value: Value): boolean {
  return containsPart(value, isTableReference);
}

function containsPart(value: Value, matches: (part: StringPart | Value) => boolean): boolean {
  return matches(value) || (isRichString(value) && value.parts.some((part) => partContains(part, matches)));
}

function partContains(part: StringPart, matches: (part: StringPart | Value) => boolean): boolean {
  return matches(part) || (isPresentedPart(part) && part.content.some((inner) => partContains(inner, matches)));
}

export function hasMarkup(value: Value) {
  return isRichString(value) && value.parts.some(isPresentedPart);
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
  return joinParts([...stringParts(left), ...stringParts(right)]);
}

export function joinParts(parts: readonly StringPart[]): string | RichString {
  const joined: StringPart[] = [];
  for (const part of parts) {
    const last = joined.at(-1);
    if (typeof part === "string" && typeof last === "string") {
      joined[joined.length - 1] = last + part;
    } else if (part !== "") {
      joined.push(part);
    }
  }
  return joined.every((part) => typeof part === "string") ? joined.join("") : Object.freeze({ parts: Object.freeze(joined) });
}

export function trimParts(parts: readonly StringPart[]): readonly StringPart[] {
  const first = parts.findIndex((part) => typeof part !== "string" || part.trim() !== "");
  if (first === -1) {
    return [];
  }
  const last = parts.findLastIndex((part) => typeof part !== "string" || part.trim() !== "");
  return parts.slice(first, last + 1).map((part, index, kept) => {
    if (typeof part !== "string") {
      return part;
    }
    const start = index === 0 ? part.trimStart() : part;
    return index === kept.length - 1 ? start.trimEnd() : start;
  });
}

export function stringParts(value: Value): readonly StringPart[] {
  if (isRichString(value)) {
    return value.parts;
  }
  return isReferenceValue(value) ? [value] : [formatValue(value)];
}

export function referenceIn(value: Value): ReferenceValue | undefined {
  if (isRichString(value)) {
    return value.parts.find((part): part is ReferenceValue => typeof part !== "string" && !isPresentedPart(part));
  }
  return isReferenceValue(value) ? value : undefined;
}

export function referenceLiteral({ tab, key }: ReferenceValue) {
  return `#${tab}.${key}`;
}

export function formatValue(value: Value): string {
  if (isMapValue(value)) {
    return mapLiteral(value, entryLiteral);
  }
  if (isReferenceValue(value)) {
    return referenceLiteral(value);
  }
  if (isRichString(value)) {
    return partsText(value.parts);
  }
  return typeof value === "number" ? formatNumber(value) : String(value);
}

export function partsText(parts: readonly StringPart[], referenceText: (reference: ReferenceValue) => string = referenceLiteral): string {
  if (!parts.some(hasBlock)) {
    return parts.map((part) => (typeof part === "string" ? part : isPresentedPart(part) ? presentedText(part, referenceText) : referenceText(part))).join("");
  }
  return flowText(
    layoutFlow(textNodes(parts, referenceText)),
    (text) => text,
    (key) => referenceText(referenceValue("icon", key)),
  );
}

function hasBlock(part: StringPart): boolean {
  return typeof part !== "string" && (isPresentedPart(part) ? isBlockStyle(part.style) || part.content.some(hasBlock) : part.tab === TABLE_TAB);
}

function textNodes(parts: readonly StringPart[], referenceText: (reference: ReferenceValue) => string): FlowNode<string>[] {
  return parts.map((part): FlowNode<string> => {
    if (typeof part === "string") {
      return { kind: "text", text: part };
    }
    if (!isPresentedPart(part)) {
      return { kind: "leaf", meta: referenceText(part), ...(part.tab === TABLE_TAB ? { block: true as const } : {}) };
    }
    if (part.control !== undefined) {
      return { kind: "leaf", meta: presentedText(part, referenceText) };
    }
    return { kind: "span", meta: "", ...(part.style === undefined ? {} : { style: part.style }), children: textNodes(part.content, referenceText) };
  });
}

function presentedText({ content, control }: PresentedPart, referenceText?: (reference: ReferenceValue) => string): string {
  switch (control?.kind) {
    case "checkbox":
      return String(control.checked);
    case "number":
      return partsText(numberParts(control.value, control.format), referenceText);
    default:
      return partsText(content, referenceText);
  }
}

export function sourceLiteral(value: Value): string {
  if (isMapValue(value)) {
    return mapLiteral(value, sourceLiteral, true);
  }
  if (isReferenceValue(value)) {
    return referenceLiteral(value);
  }
  if (isRichString(value)) {
    return value.parts
      .map((part) => (typeof part === "string" ? stringLiteral(part) : isPresentedPart(part) ? stringLiteral(presentedText(part)) : referenceLiteral(part)))
      .join(" + ");
  }
  return typeof value === "string" ? stringLiteral(value) : String(value);
}

export function valuesEqual(a: Value, b: Value): boolean {
  return sameData(a, b);
}

function mapLiteral(map: MapValue, formatEntry: (value: Value) => string, shorthand = false) {
  const entries = [...map].map(([key, value]) =>
    shorthand && value === key && isValidIdentifier(key) ? key : `${isValidIdentifier(key) ? key : stringLiteral(key)}: ${formatEntry(value)}`,
  );
  return `{${entries.join(", ")}}`;
}

function stringLiteral(value: string) {
  return `"${value.replace(/[\\"\n\t]/g, (char) => ESCAPED_CHARACTERS[char] ?? char)}"`;
}

function entryLiteral(value: Value): string {
  if (isStringValue(value)) {
    return sourceLiteral(value);
  }
  if (typeof value === "number") {
    const rounded = Number(value.toFixed(2));
    return Object.is(rounded, -0) ? "0" : String(rounded);
  }
  return formatValue(value);
}
