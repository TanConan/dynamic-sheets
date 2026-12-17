import { z } from "zod";

import { copyName, keyProblem, type KeyProblem } from "@/model/names";
import type { ResourceReference, ResourceRenames } from "@/model/resources";
import { expressionOccurrences } from "@/script/uses";
import { renameInExpressionField } from "@/script/rename";
import { isValidIdentifier } from "@/script/identifiers";
import { parseExpressionField } from "@/script/template";
import { STYLE_TAB, TABLE_TAB } from "@/script/values";

export const NEW_STYLE_KEY = "style";

export const styleContentSchema = z.object({
  style: z.string(),
});

export const sheetStyleSchema = styleContentSchema.extend({
  key: z.string().refine(isValidIdentifier),
});

export type StyleContent = z.infer<typeof styleContentSchema>;
export type SheetStyle = z.infer<typeof sheetStyleSchema>;

const REFERENCE_KIND_TABS: Readonly<Record<string, string>> = { colors: "color", icons: "icon", images: "image", tables: TABLE_TAB, styles: STYLE_TAB };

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
  let style = content.style;
  for (const [tab, names] of renames) {
    const referenceTab = REFERENCE_KIND_TABS[tab];
    if (referenceTab !== undefined) {
      style = renameInExpressionField(style, { kind: "references", tab: referenceTab, names });
    }
  }
  return { style };
}

export function styleReferences({ style }: StyleContent): ResourceReference[] {
  const parsed = parseExpressionField(style);
  if (!parsed.ok) {
    return [];
  }
  const references = expressionOccurrences(parsed.value).flatMap((occurrence): ResourceReference[] => {
    const [, referenceTab, key] = /^#(\w+)\.(\w+)$/.exec(occurrence.target) ?? [];
    return referenceTab === undefined || key === undefined ? [] : [{ referenceTab, key }];
  });
  return references.filter(
    (reference, index) => references.findIndex((other) => other.referenceTab === reference.referenceTab && other.key === reference.key) === index,
  );
}
