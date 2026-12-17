import type { StringPart } from "@/script";
import type { SheetElement } from "@/model/elements";
import type { ResourceKind } from "@/model/resources";
import { sameData } from "@/script/same-data";
import type { Page, Sheet } from "@/model/sheet";

export const SHEET_SUBJECTS = ["pages", "elements", "values", "pageSize", "cellSize", "sheetName"] as const;

export type SheetSubject = (typeof SHEET_SUBJECTS)[number];

const LAYOUT_SUBJECTS: ReadonlySet<string> = new Set<SheetSubject>(["pageSize", "cellSize"]);

export interface ChangeRename {
  subject: string;
  from: string;
  to: string;
}

export interface ChangeMove {
  subject: string;
  key: string;
}

export interface ChangeAction {
  label: readonly StringPart[];
  elementId: string;
}

export interface ChangeNote {
  renames?: readonly ChangeRename[];
  moves?: readonly ChangeMove[];
  action?: ChangeAction;
}

export type ChangeKind = Pick<ResourceKind, "tab" | "resourcesOf">;

export type ChangeEffect = "restored" | "removed" | "changed" | "renamed" | "moved" | "reordered";

export interface SheetChange {
  subject: string;
  key: string;
  effect: ChangeEffect;
  from?: string;
}

interface Keyed<Item> {
  key: string;
  item: Item;
}

function orderChange(subject: string, beforeKeys: readonly string[], afterKeys: readonly string[], moves: readonly ChangeMove[]): SheetChange[] {
  if (beforeKeys.every((key, index) => afterKeys[index] === key)) {
    return [];
  }
  const kept = new Set(afterKeys);
  const moved = moves.find((move) => move.subject === subject && kept.has(move.key));
  return [{ subject, key: moved?.key ?? "", effect: "reordered" }];
}

function resourceChangesOf(kind: ChangeKind, before: Sheet, after: Sheet, { renames = [], moves = [] }: ChangeNote): SheetChange[] {
  const subject = kind.tab;
  const beforeResources = kind.resourcesOf(before);
  const afterResources = kind.resourcesOf(after);
  const renamed = new Map(renames.filter((rename) => rename.subject === subject && rename.from in beforeResources).map((rename) => [rename.from, rename.to]));
  const kept = new Set<string>();
  const changes: SheetChange[] = [];

  for (const [key, content] of Object.entries(beforeResources)) {
    const afterKey = renamed.get(key) ?? key;
    if (!(afterKey in afterResources)) {
      changes.push({ subject, key, effect: "removed" });
      continue;
    }
    kept.add(afterKey);
    if (afterKey !== key) {
      changes.push({ subject, key: afterKey, effect: "renamed", from: key });
    } else if (!sameData(content, afterResources[afterKey])) {
      changes.push({ subject, key, effect: "changed" });
    }
  }
  for (const key of Object.keys(afterResources).filter((candidate) => !kept.has(candidate))) {
    changes.push({ subject, key, effect: "restored" });
  }

  const beforeOrder = Object.keys(beforeResources)
    .map((key) => renamed.get(key) ?? key)
    .filter((key) => kept.has(key));
  const afterOrder = Object.keys(afterResources).filter((key) => kept.has(key));
  return [...changes, ...orderChange(subject, beforeOrder, afterOrder, moves)];
}

export function resourceChanges(before: Sheet, after: Sheet, note: ChangeNote, kinds: readonly ChangeKind[]): SheetChange[] {
  const kindSubjects = new Set(kinds.map((kind) => kind.tab));
  const otherRenames = (note.renames ?? [])
    .filter((rename) => !kindSubjects.has(rename.subject))
    .map((rename): SheetChange => ({ subject: rename.subject, key: rename.to, effect: "renamed", from: rename.from }));
  return [...kinds.flatMap((kind) => resourceChangesOf(kind, before, after, note)), ...otherRenames];
}

function pageChanges(before: Sheet, after: Sheet, moves: readonly ChangeMove[]): SheetChange[] {
  const afterPages = new Map(after.layout.pages.map((page) => [page.id, page]));
  const beforeIds = new Set(before.layout.pages.map((page) => page.id));
  const changes: SheetChange[] = [];
  for (const page of before.layout.pages) {
    const current = afterPages.get(page.id);
    if (current === undefined) {
      changes.push({ subject: "pages", key: page.id, effect: "removed" });
    } else if (current.name !== page.name) {
      changes.push({ subject: "pages", key: page.id, effect: "renamed", from: page.name });
    } else if (current.showName !== page.showName) {
      changes.push({ subject: "pages", key: page.id, effect: "changed" });
    }
  }
  for (const page of after.layout.pages.filter((candidate) => !beforeIds.has(candidate.id))) {
    changes.push({ subject: "pages", key: page.id, effect: "restored" });
  }
  const keptBefore = before.layout.pages.map((page) => page.id).filter((id) => afterPages.has(id));
  const keptAfter = after.layout.pages.map((page) => page.id).filter((id) => beforeIds.has(id));
  return [...changes, ...orderChange("pages", keptBefore, keptAfter, moves)];
}

function placedElements(pages: readonly Page[]): Map<string, Keyed<SheetElement>> {
  return new Map(pages.flatMap((page) => page.elements.map((element) => [element.id, { key: page.id, item: element }] as const)));
}

function withoutPlacement(element: SheetElement) {
  return JSON.stringify({ ...element, x: 0, y: 0, w: 0, h: 0 });
}

function elementEffect(before: Keyed<SheetElement>, after: Keyed<SheetElement>): ChangeEffect | undefined {
  if (withoutPlacement(before.item) !== withoutPlacement(after.item)) {
    return "changed";
  }
  const { x, y, w, h } = before.item;
  const moved = before.key !== after.key || x !== after.item.x || y !== after.item.y || w !== after.item.w || h !== after.item.h;
  return moved ? "moved" : undefined;
}

function elementChanges(before: Sheet, after: Sheet): SheetChange[] {
  const beforePageIds = new Set(before.layout.pages.map((page) => page.id));
  const afterPageIds = new Set(after.layout.pages.map((page) => page.id));
  const beforeElements = placedElements(before.layout.pages);
  const afterElements = placedElements(after.layout.pages);
  const changes: SheetChange[] = [];
  for (const [id, placed] of beforeElements) {
    const current = afterElements.get(id);
    const effect = current === undefined ? (afterPageIds.has(placed.key) ? "removed" : undefined) : elementEffect(placed, current);
    if (effect !== undefined) {
      changes.push({ subject: "elements", key: id, effect });
    }
  }
  for (const [id, placed] of afterElements) {
    if (!beforeElements.has(id) && beforePageIds.has(placed.key)) {
      changes.push({ subject: "elements", key: id, effect: "restored" });
    }
  }
  return changes;
}

function valueChanges(before: Sheet, after: Sheet, elementChanges: readonly SheetChange[]): SheetChange[] {
  const beforeElements = placedElements(before.layout.pages);
  const afterElements = placedElements(after.layout.pages);
  const changedElements = new Set(elementChanges.map((change) => change.key));
  const ids = new Set([...Object.keys(before.values), ...Object.keys(after.values)]);
  return [...ids]
    .filter((id) => before.values[id] !== after.values[id] && beforeElements.has(id) && afterElements.has(id) && !changedElements.has(id))
    .map((id) => ({ subject: "values", key: id, effect: "changed" }));
}

function settingChanges(before: Sheet, after: Sheet): SheetChange[] {
  const changed: [SheetSubject, boolean][] = [
    ["pageSize", !sameData(before.layout.page, after.layout.page)],
    ["cellSize", before.layout.grid.cellSize !== after.layout.grid.cellSize],
    ["sheetName", before.name !== after.name],
  ];
  return changed.filter(([, differs]) => differs).map(([subject]) => ({ subject, key: "", effect: "changed" }));
}

export function sheetChanges(before: Sheet, after: Sheet, note: ChangeNote, kinds: readonly ChangeKind[]): SheetChange[] {
  const resources = resourceChanges(before, after, note, kinds);
  if ((note.renames ?? []).length > 0) {
    return resources;
  }
  const settings = settingChanges(before, after);
  if (settings.some((change) => LAYOUT_SUBJECTS.has(change.subject))) {
    return settings;
  }
  const elements = elementChanges(before, after);
  return [...elements, ...valueChanges(before, after, elements), ...pageChanges(before, after, note.moves ?? []), ...settings, ...resources];
}

export function reversedNote({ renames, moves, action }: ChangeNote): ChangeNote {
  return { renames: renames?.map(({ subject, from, to }) => ({ subject, from: to, to: from })), moves, ...(action === undefined ? {} : { action }) };
}
