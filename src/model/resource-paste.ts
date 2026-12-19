import { copyName } from "@/model/names";
import { sameData } from "@/script/same-data";
import type { ResourceContents, ResourceKind, ResourceRenames } from "@/model/resources";

export const RESOURCE_CHOICES = ["copy", "existing", "skip"] as const;

export type ResourceChoice = (typeof RESOURCE_CHOICES)[number];

export type ResourceChoices = Readonly<Record<string, ResourceChoice>>;

export interface ResourcePasteEntry {
  id: string;
  tab: string;
  key: string;
  content: unknown;
  existing?: { content: unknown };
  copyKey: string;
}

export interface ResourcePastePlan {
  entries: ResourcePasteEntry[];
}

export interface AddedResource {
  tab: string;
  key: string;
  content: unknown;
}

export interface ResolvedResourcePaste {
  added: AddedResource[];
  renames: ResourceRenames;
}

export function planResourcePaste(copied: ResourceContents, target: ResourceContents, kinds: readonly ResourceKind[]): ResourcePastePlan {
  const entries = kinds.flatMap(({ tab, isBuiltIn }) => {
    const copiedOfTab = copied[tab] ?? {};
    const targetOfTab = target[tab] ?? {};
    const taken = new Set([...Object.keys(targetOfTab), ...Object.keys(copiedOfTab)]);
    return Object.entries(copiedOfTab).flatMap(([key, content]): ResourcePasteEntry[] => {
      if (isBuiltIn?.(key) === true) {
        return [];
      }
      if (!(key in targetOfTab)) {
        return [{ id: entryId(tab, key), tab, key, content, copyKey: key }];
      }
      const existing = targetOfTab[key];
      if (sameData(content, existing)) {
        return [];
      }
      const copyKey = copyName(key, taken);
      taken.add(copyKey);
      return [{ id: entryId(tab, key), tab, key, content, existing: { content: existing }, copyKey }];
    });
  });
  return { entries };
}

export function canUseExisting(entry: ResourcePasteEntry) {
  return entry.existing !== undefined;
}

export function isChoiceAvailable(entry: ResourcePasteEntry, choice: ResourceChoice) {
  return choice !== "existing" || canUseExisting(entry);
}

export function defaultChoices(plan: ResourcePastePlan): ResourceChoices {
  return Object.fromEntries(plan.entries.map((entry) => [entry.id, canUseExisting(entry) ? "existing" : "copy"]));
}

export function commonChoice(plan: ResourcePastePlan, choices: ResourceChoices): ResourceChoice | undefined {
  const chosen = new Set(plan.entries.map((entry) => choices[entry.id]));
  const [only] = chosen;
  return chosen.size === 1 ? only : undefined;
}

export function chooseForAll(plan: ResourcePastePlan, choices: ResourceChoices, choice: ResourceChoice): ResourceChoices {
  return Object.fromEntries(
    plan.entries.flatMap((entry) => {
      const current = choices[entry.id];
      const next = isChoiceAvailable(entry, choice) ? choice : current;
      return next === undefined ? [] : [[entry.id, next]];
    }),
  );
}

export function resolveResourcePaste(plan: ResourcePastePlan, choices: ResourceChoices, kinds: readonly ResourceKind[]): ResolvedResourcePaste {
  const renames = new Map<string, Map<string, string>>();
  const copied = plan.entries.filter((entry) => choices[entry.id] === "copy");
  for (const entry of copied.filter((candidate) => candidate.copyKey !== candidate.key)) {
    const tabRenames = renames.get(entry.tab) ?? new Map<string, string>();
    tabRenames.set(entry.key, entry.copyKey);
    renames.set(entry.tab, tabRenames);
  }
  const kindOf = new Map(kinds.map((kind) => [kind.tab, kind]));
  const added = copied.map((entry) => ({
    tab: entry.tab,
    key: entry.copyKey,
    content: kindOf.get(entry.tab)?.renameReferences(entry.content, renames) ?? entry.content,
  }));
  return { added, renames };
}

function entryId(tab: string, key: string) {
  return `${tab}.${key}`;
}
