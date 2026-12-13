import { z } from "zod";

import { keyProblem, type KeyProblem } from "@/model/names";
import type { Sheet } from "@/model/sheet";
import type { ChangeKind } from "@/model/sheet-changes";
import { isValidIdentifier } from "@/script/identifiers";

export const NEW_GROUP_KEY = "group";
export const MIN_ANONYMOUS_GROUP_SIZE = 2;

export const sheetGroupSchema = z.object({
  id: z.string().min(1),
  key: z.string().refine(isValidIdentifier),
  visibleWhen: z.string().default(""),
});

export type SheetGroup = z.infer<typeof sheetGroupSchema>;

export const groupChangeKind: ChangeKind = {
  tab: "groups",
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.groups.map(({ key, visibleWhen }) => [key, { visibleWhen }])),
};

export function createGroup(key: string, visibleWhen = ""): SheetGroup {
  return { id: crypto.randomUUID(), key, visibleWhen };
}

export function groupKeyProblem(groups: readonly SheetGroup[], key: string, currentKey: string | undefined): KeyProblem | undefined {
  return keyProblem(key, currentKey, (candidate) => groups.some((group) => group.key === candidate));
}

export function groupProblems(sheet: Sheet): string[] {
  const named = new Set(sheet.resources.groups.map((group) => group.id));
  const pagesOfGroups = new Map<string, Set<string>>();
  const sizes = new Map<string, number>();
  for (const page of sheet.layout.pages) {
    for (const { group } of page.elements) {
      if (group !== null) {
        pagesOfGroups.set(group, (pagesOfGroups.get(group) ?? new Set()).add(page.id));
        sizes.set(group, (sizes.get(group) ?? 0) + 1);
      }
    }
  }
  return [
    ...[...pagesOfGroups].filter(([, pageIds]) => pageIds.size > 1).map(([group]) => `Group "${group}" spans several pages`),
    ...[...sizes]
      .filter(([group, size]) => !named.has(group) && size < MIN_ANONYMOUS_GROUP_SIZE)
      .map(([group]) => `Anonymous group "${group}" has fewer than ${MIN_ANONYMOUS_GROUP_SIZE} elements`),
  ];
}
