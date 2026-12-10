import type { z } from "zod";

import type { Sheet } from "@/model/sheet";

export const RESOURCE_TABS = ["variables", "functions", "icons", "images", "colors", "tables", "groups"] as const;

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
}

export interface ResourceReference {
  referenceTab: string;
  key: string;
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

export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const aEntries = Object.entries(a);
  const bRecord = b as Record<string, unknown>;
  return aEntries.length === Object.keys(b).length && aEntries.every(([key, value]) => key in bRecord && sameContent(value, bRecord[key]));
}
