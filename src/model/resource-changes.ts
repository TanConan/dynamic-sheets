import { sameContent, type ResourceKind } from "@/model/resources";
import type { Sheet } from "@/model/sheet";

export interface ResourceRename {
  tab: string;
  from: string;
  to: string;
}

export interface ResourceMove {
  tab: string;
  key: string;
}

export interface ResourceNote {
  renames?: readonly ResourceRename[];
  moves?: readonly ResourceMove[];
}

export type ResourceEffect = "restored" | "removed" | "changed" | "renamed" | "reordered";

export interface ResourceChange {
  tab: string;
  key: string;
  effect: ResourceEffect;
  from?: string;
}

function tabChanges(kind: ResourceKind, before: Sheet, after: Sheet, { renames = [], moves = [] }: ResourceNote): ResourceChange[] {
  const { tab } = kind;
  const beforeResources = kind.resourcesOf(before);
  const afterResources = kind.resourcesOf(after);
  const renamed = new Map(renames.filter((rename) => rename.tab === tab && rename.from in beforeResources).map((rename) => [rename.from, rename.to]));
  const kept = new Set<string>();
  const changes: ResourceChange[] = [];

  for (const [key, content] of Object.entries(beforeResources)) {
    const afterKey = renamed.get(key) ?? key;
    if (!(afterKey in afterResources)) {
      changes.push({ tab, key, effect: "removed" });
      continue;
    }
    kept.add(afterKey);
    if (afterKey !== key) {
      changes.push({ tab, key: afterKey, effect: "renamed", from: key });
    } else if (!sameContent(content, afterResources[afterKey])) {
      changes.push({ tab, key, effect: "changed" });
    }
  }
  for (const key of Object.keys(afterResources).filter((candidate) => !kept.has(candidate))) {
    changes.push({ tab, key, effect: "restored" });
  }

  const beforeOrder = Object.keys(beforeResources)
    .map((key) => renamed.get(key) ?? key)
    .filter((key) => kept.has(key));
  const afterOrder = Object.keys(afterResources).filter((key) => kept.has(key));
  if (beforeOrder.some((key, index) => afterOrder[index] !== key)) {
    const moved = moves.find((move) => move.tab === tab && kept.has(move.key));
    changes.push({ tab, key: moved?.key ?? "", effect: "reordered" });
  }
  return changes;
}

export function resourceChanges(before: Sheet, after: Sheet, note: ResourceNote, kinds: readonly ResourceKind[]): ResourceChange[] {
  const kindTabs = new Set(kinds.map((kind) => kind.tab));
  const otherRenames = (note.renames ?? [])
    .filter((rename) => !kindTabs.has(rename.tab))
    .map((rename): ResourceChange => ({ tab: rename.tab, key: rename.to, effect: "renamed", from: rename.from }));
  return [...kinds.flatMap((kind) => tabChanges(kind, before, after, note)), ...otherRenames];
}

export function reversedNote({ renames, moves }: ResourceNote): ResourceNote {
  return { renames: renames?.map(({ tab, from, to }) => ({ tab, from: to, to: from })), moves };
}
