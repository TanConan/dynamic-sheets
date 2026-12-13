import { defineStore } from "pinia";

import { useLocate } from "@/composables/use-locate";
import { i18n } from "@/i18n";
import { richMessage } from "@/i18n/rich-message";
import type { SheetElement } from "@/model/elements";
import { RESOURCE_KINDS } from "@/model/resource-kinds";
import { isResourceTab } from "@/model/resources";
import { groupChangeKind } from "@/model/sheet-groups";
import type { Sheet } from "@/model/sheet";
import { reversedNote, sheetChanges, type ChangeAction, type ChangeEffect, type ChangeNote, type SheetChange } from "@/model/sheet-changes";
import { useDialogStore } from "@/stores/dialog-store";
import type { TravelDirection } from "@/stores/history-store";
import { useToastStore, type ToastAction } from "@/stores/toast-store";
import type { Tone } from "@/components/ui/types";
import IconRedo2 from "~icons/lucide/redo-2";
import IconUndo2 from "~icons/lucide/undo-2";

const EFFECT_TONES: Partial<Record<ChangeEffect, Tone>> = { restored: "success", removed: "warning" };

const CHANGE_KINDS = [...RESOURCE_KINDS, groupChangeKind];

const DIRECTED_EFFECTS: ReadonlySet<ChangeEffect> = new Set(["changed", "moved", "renamed", "reordered"]);

export const useUndoToastStore = defineStore("undo-toast", () => {
  const toasts = useToastStore();
  const dialogs = useDialogStore();
  const { showElements, showSheetName } = useLocate();
  const { t } = i18n.global;

  function findElement(sheet: Sheet, elementId: string) {
    return sheet.layout.pages.flatMap((page) => page.elements).find((element) => element.id === elementId);
  }

  function elementName(element: SheetElement | undefined) {
    if (element === undefined) {
      return "";
    }
    const type = t(`elements.types.${element.type}`);
    return "name" in element && element.name !== ""
      ? t("undoToast.subject.element", { type, name: element.name })
      : t("undoToast.subject.unnamedElement", { type });
  }

  function pageNumber(sheet: Sheet, pageId: string) {
    const number = sheet.layout.pages.findIndex((page) => page.id === pageId) + 1;
    return number === 0 ? undefined : t("sheet.page", { number });
  }

  function subjectOf(change: SheetChange, before: Sheet, after: Sheet) {
    const name = change.from ?? change.key;
    switch (change.subject) {
      case "elements":
        return elementName(findElement(after, change.key) ?? findElement(before, change.key));
      case "values":
        return t("undoToast.subject.value", { element: elementName(findElement(after, change.key)) });
      case "pages":
        return pageNumber(after, change.key) ?? pageNumber(before, change.key) ?? "";
      default:
        return t(`undoToast.subject.${change.subject}`, { name });
    }
  }

  function renamedTo(change: SheetChange, after: Sheet) {
    if (change.subject !== "pages") {
      return change.key;
    }
    return t("undoToast.quoted", { name: after.layout.pages.find((page) => page.id === change.key)?.name ?? "" });
  }

  function singleMessage(change: SheetChange, direction: TravelDirection, before: Sheet, after: Sheet) {
    if (!DIRECTED_EFFECTS.has(change.effect)) {
      return t(`undoToast.${change.effect}`, { subject: subjectOf(change, before, after) });
    }
    const subject = change.effect === "reordered" ? t(`undoToast.order.${change.subject}`) : subjectOf(change, before, after);
    return t(`undoToast.${change.effect}${direction === "undo" ? "Back" : "Again"}`, { subject, to: renamedTo(change, after) });
  }

  function subjectCounts(changes: readonly SheetChange[]) {
    const counts = new Map<string, number>();
    changes.forEach(({ subject }) => counts.set(subject, (counts.get(subject) ?? 0) + 1));
    const parts = [...counts].map(([subject, count]) => t(`undoToast.count.${subject}`, { count }, count));
    return new Intl.ListFormat(i18n.global.locale.value, { type: "conjunction" }).format(parts);
  }

  function severalMessage(changes: readonly SheetChange[], direction: TravelDirection, effect: ChangeEffect | undefined) {
    const subjects = subjectCounts(changes);
    if (effect === "restored" || effect === "removed") {
      return t(`undoToast.several.${effect}`, { subjects });
    }
    return t(direction === "undo" ? "undoToast.several.undone" : "undoToast.several.redone", { subjects });
  }

  function message(changes: readonly SheetChange[], direction: TravelDirection, effect: ChangeEffect | undefined, before: Sheet, after: Sheet) {
    const [first] = changes;
    if (first === undefined) {
      return t(direction === "undo" ? "undoToast.undone" : "undoToast.redone");
    }
    return changes.length === 1 ? singleMessage(first, direction, before, after) : severalMessage(changes, direction, effect);
  }

  function keysOf(changes: readonly SheetChange[], subject: string) {
    return changes.filter((change) => change.subject === subject && change.effect !== "removed" && change.key !== "").map((change) => change.key);
  }

  function settingsOf(changes: readonly SheetChange[]) {
    return changes.filter((change) => change.subject === "pageSize" || change.subject === "cellSize").map((change) => change.subject);
  }

  function showAction(changes: readonly SheetChange[]): ToastAction | undefined {
    const target = changes.find((change) => change.effect !== "removed");
    if (target === undefined) {
      return undefined;
    }
    const { subject } = target;
    const label = t("common.show");
    if (isResourceTab(subject)) {
      return { label, run: () => dialogs.open({ kind: "resources", tab: subject, highlight: keysOf(changes, subject) }) };
    }
    switch (subject) {
      case "elements":
        return { label, run: () => void showElements(keysOf(changes, subject), "design") };
      case "values":
        return { label, run: () => void showElements(keysOf(changes, subject), "fill") };
      case "pages":
        return { label, run: () => dialogs.open({ kind: "settings", tab: "pages", highlight: keysOf(changes, subject) }) };
      case "sheetName":
        return { label, run: () => void showSheetName() };
      default:
        return { label, run: () => dialogs.open({ kind: "settings", tab: "page", highlight: settingsOf(changes) }) };
    }
  }

  function announce(direction: TravelDirection, from: string, to: string, stepNote: ChangeNote) {
    const note = direction === "undo" ? reversedNote(stepNote) : stepNote;
    const before = JSON.parse(from) as Sheet;
    const after = JSON.parse(to) as Sheet;
    const changes = sheetChanges(before, after, note, CHANGE_KINDS);
    const [first] = changes;
    const effect = first !== undefined && changes.every((change) => change.effect === first.effect) ? first.effect : undefined;
    toasts.show({
      icon: direction === "undo" ? IconUndo2 : IconRedo2,
      replaces: "history",
      ...(note.action === undefined
        ? {
            message: message(changes, direction, effect, before, after),
            tone: (effect === undefined ? undefined : EFFECT_TONES[effect]) ?? "neutral",
            action: showAction(changes),
          }
        : actionToast(note.action, direction)),
    });
  }

  function actionToast({ label, elementId }: ChangeAction, direction: TravelDirection) {
    const message = richMessage(direction === "undo" ? "undoToast.actionUndone" : "undoToast.actionRedone", { action: label });
    const action: ToastAction = { label: t("common.show"), run: () => void showElements([elementId], "fill") };
    return { message, tone: "neutral" as const, action };
  }

  return { announce };
});
