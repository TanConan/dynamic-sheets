import type { z } from "zod";

import type { Sheet } from "@/model/sheet";
import type { Rename } from "@/script/rename";
import type { Occurrence } from "@/script/uses";
import { STYLE_TAB, TABLE_TAB } from "@/script/values";

export const RESOURCE_TABS = ["variables", "functions", "icons", "images", "colors", "styles", "tables", "groups"] as const;

export type ResourceTab = (typeof RESOURCE_TABS)[number];

export function isResourceTab(tab: string): tab is ResourceTab {
  return (RESOURCE_TABS as readonly string[]).includes(tab);
}

export type ResourceContents = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

export type ResourceRenames = ReadonlyMap<string, ReadonlyMap<string, string>>;

export interface ResourceKind {
  tab: string;
  referenceTab: string;
  schema: z.ZodType;
  resourcesOf(sheet: Sheet): Readonly<Record<string, unknown>>;
  add(sheet: Sheet, key: string, content: unknown): void;
  renameReferences(content: unknown, renames: ResourceRenames): unknown;
  filesOf?(content: unknown): string[];
  referencesOf?(content: unknown): ResourceReference[];
  isBuiltIn?(key: string): boolean;
}

export interface ResourceReference {
  referenceTab: string;
  key: string;
}

const REFERENCE_TABS_OF_KINDS: Readonly<Record<string, string>> = { colors: "color", icons: "icon", images: "image", tables: TABLE_TAB, styles: STYLE_TAB };

const REFERENCE_TARGET = /^#(\w+)\.(\w+)$/;

export function referenceRenames(renames: ResourceRenames): Extract<Rename, { kind: "references" }>[] {
  return [...renames].flatMap(([tab, names]) => {
    const referenceTab = REFERENCE_TABS_OF_KINDS[tab];
    return referenceTab === undefined ? [] : [{ kind: "references" as const, tab: referenceTab, names }];
  });
}

export function occurrenceReferences(occurrences: readonly Pick<Occurrence, "target">[]): ResourceReference[] {
  const references = occurrences.flatMap((occurrence): ResourceReference[] => {
    const [, referenceTab, key] = REFERENCE_TARGET.exec(occurrence.target) ?? [];
    return referenceTab === undefined || key === undefined ? [] : [{ referenceTab, key }];
  });
  return uniqueReferences(references);
}

export function uniqueReferences(references: readonly ResourceReference[]): ResourceReference[] {
  return references.filter(
    (reference, index) => references.findIndex((other) => other.referenceTab === reference.referenceTab && other.key === reference.key) === index,
  );
}

export function resourceFiles(resources: ResourceContents, kinds: readonly ResourceKind[]): string[] {
  return kinds.flatMap((kind) => Object.values(resources[kind.tab] ?? {}).flatMap((content) => kind.filesOf?.(content) ?? []));
}

export function sheetResources(sheet: Sheet, kinds: readonly ResourceKind[]): ResourceContents {
  return Object.fromEntries(kinds.map((kind) => [kind.tab, kind.resourcesOf(sheet)]));
}

export function pickResources(resources: Readonly<Record<string, unknown>>, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(keys.flatMap((key) => (Object.hasOwn(resources, key) ? [[key, resources[key]]] : [])));
}

export function validResources(resources: ResourceContents, kinds: readonly ResourceKind[]): ResourceContents {
  return Object.fromEntries(
    kinds.flatMap((kind) => {
      const entries = Object.entries(resources[kind.tab] ?? {}).filter(([, content]) => kind.schema.safeParse(content).success);
      return entries.length === 0 ? [] : [[kind.tab, Object.fromEntries(entries)]];
    }),
  );
}
