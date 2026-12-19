import { z } from "zod";

import { copyName, keyProblem, type KeyProblem } from "@/model/names";
import { occurrenceReferences, referenceRenames, type ResourceReference, type ResourceRenames } from "@/model/resources";
import { expressionOccurrences } from "@/script/uses";
import { renameInExpressionField } from "@/script/rename";
import { isValidIdentifier } from "@/script/identifiers";
import { parseExpressionField } from "@/script/template";

export const NEW_STYLE_KEY = "style";

export const styleContentSchema = z.object({
  style: z.string(),
});

export const sheetStyleSchema = styleContentSchema.extend({
  key: z.string().refine(isValidIdentifier),
});

export type StyleContent = z.infer<typeof styleContentSchema>;
export type SheetStyle = z.infer<typeof sheetStyleSchema>;

export const BUILT_IN_STYLES = {
  bold: '{fontWeight: "bold"}',
  italic: '{fontStyle: "italic"}',
  underline: "{underline: true}",
  strike: "{strikethrough: true}",
  small: "{fontSize: 8}",
  h1: '{block: true, fontSize: 16, fontWeight: "bold"}',
  h2: '{block: true, fontSize: 13, fontWeight: "bold"}',
  h3: '{block: true, fontSize: 11, fontWeight: "bold"}',
  bullet1: '{block: true, marker: "•", indent: 1}',
  bullet2: '{block: true, marker: "◦", indent: 2}',
  bullet3: '{block: true, marker: "▪", indent: 3}',
  number1: '{block: true, marker: "1", indent: 1}',
  number2: '{block: true, marker: "a", indent: 2}',
  number3: '{block: true, marker: "i", indent: 3}',
  quote: "{block: true, borderSides: {start}, borderWidth: 1, padding: 6}",
  callout: "{block: true, boxBackground: #color.border, borderRadius: 3, padding: 4}",
  separator: "{block: true, borderSides: {bottom}, borderWidth: 0.5}",
} as const;

export type BuiltInStyleKey = keyof typeof BUILT_IN_STYLES;

export const BUILT_IN_STYLE_KEYS = Object.keys(BUILT_IN_STYLES) as BuiltInStyleKey[];

export function isBuiltInStyleKey(key: string): key is BuiltInStyleKey {
  return Object.hasOwn(BUILT_IN_STYLES, key);
}

export function defaultStyles(): SheetStyle[] {
  return BUILT_IN_STYLE_KEYS.map((key) => ({ key, style: BUILT_IN_STYLES[key] }));
}

export function withBuiltInStyles(styles: readonly SheetStyle[]): SheetStyle[] {
  const byKey = new Map(styles.map((style) => [style.key, style]));
  return [...BUILT_IN_STYLE_KEYS.map((key) => byKey.get(key) ?? { key, style: BUILT_IN_STYLES[key] }), ...customStyles(styles)];
}

export function builtInStyles(styles: readonly SheetStyle[]): SheetStyle[] {
  return BUILT_IN_STYLE_KEYS.flatMap((key) => styles.filter((style) => style.key === key));
}

export function customStyles(styles: readonly SheetStyle[]): SheetStyle[] {
  return styles.filter((style) => !isBuiltInStyleKey(style.key));
}

export function styleKeyProblem(styles: readonly SheetStyle[], key: string, currentKey: string | undefined): KeyProblem | undefined {
  return keyProblem(key, currentKey, (candidate) => styles.some((style) => style.key === candidate));
}

export function newStyleKey(styles: readonly SheetStyle[]) {
  return copyName(
    NEW_STYLE_KEY,
    styles.map((style) => style.key),
  );
}

export function renameStyleReferences(content: StyleContent, renames: ResourceRenames): StyleContent {
  return { style: referenceRenames(renames).reduce((style, rename) => renameInExpressionField(style, rename), content.style) };
}

export function styleReferences({ style }: StyleContent): ResourceReference[] {
  const parsed = parseExpressionField(style);
  return parsed.ok ? occurrenceReferences(expressionOccurrences(parsed.value)) : [];
}
