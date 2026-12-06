import { defineStore } from "pinia";

import { i18n } from "@/i18n";
import { RESOURCE_KINDS } from "@/model/resource-kinds";
import { resourceChanges, reversedNote, type ResourceChange, type ResourceNote } from "@/model/resource-changes";
import { isResourceTab } from "@/model/resources";
import type { Sheet } from "@/model/sheet";
import { useDialogStore } from "@/stores/dialog-store";
import type { TravelDirection } from "@/stores/history-store";
import { useToastStore, type ToastOptions } from "@/stores/toast-store";
import type { Tone } from "@/components/ui/types";
import IconRedo2 from "~icons/lucide/redo-2";
import IconUndo2 from "~icons/lucide/undo-2";

const EFFECT_TONES: Partial<Record<ResourceChange["effect"], Tone>> = { restored: "success", removed: "warning" };

export const useUndoToastStore = defineStore("undo-toast", () => {
  const toasts = useToastStore();
  const dialogs = useDialogStore();
  const { t } = i18n.global;

  function resourceName(tab: string) {
    return t(`undoToast.resource.${tab}`);
  }

  function resourceCounts(changes: readonly ResourceChange[]) {
    const counts = new Map<string, number>();
    changes.forEach(({ tab }) => counts.set(tab, (counts.get(tab) ?? 0) + 1));
    const parts = [...counts].map(([tab, count]) => t(`undoToast.count.${tab}`, { count }, count));
    return new Intl.ListFormat(i18n.global.locale.value, { type: "conjunction" }).format(parts);
  }

  function singleMessage(change: ResourceChange, direction: TravelDirection) {
    const params = { resource: resourceName(change.tab), key: change.key, from: change.from ?? "", to: change.key };
    switch (change.effect) {
      case "restored":
      case "removed":
        return t(`undoToast.${change.effect}`, params);
      case "renamed":
        return t(direction === "undo" ? "undoToast.renamedBack" : "undoToast.renamedAgain", params);
      case "reordered":
        return t(direction === "undo" ? "undoToast.reorderedBack" : "undoToast.reorderedAgain", params);
      default:
        return t(direction === "undo" ? "undoToast.changedBack" : "undoToast.changedAgain", params);
    }
  }

  function severalMessage(changes: readonly ResourceChange[], direction: TravelDirection, effect: ResourceChange["effect"] | undefined) {
    const resources = resourceCounts(changes);
    if (effect === "restored" || effect === "removed") {
      return t(`undoToast.several.${effect}`, { resources });
    }
    return t(direction === "undo" ? "undoToast.several.undone" : "undoToast.several.redone", { resources });
  }

  function showAction(changes: readonly ResourceChange[]): ToastOptions["action"] {
    const [first] = changes;
    if (first === undefined || !isResourceTab(first.tab)) {
      return undefined;
    }
    const tab = first.tab;
    const highlight = changes.filter((change) => change.tab === tab && change.effect !== "removed" && change.key !== "").map((change) => change.key);
    return { label: t("common.show"), run: () => dialogs.open({ kind: "resources", tab, highlight }) };
  }

  function announce(direction: TravelDirection, from: string, to: string, stepNote: ResourceNote) {
    const note = direction === "undo" ? reversedNote(stepNote) : stepNote;
    const changes = resourceChanges(JSON.parse(from) as Sheet, JSON.parse(to) as Sheet, note, RESOURCE_KINDS);
    const [first] = changes;
    if (first === undefined) {
      return;
    }
    const effect = changes.every((change) => change.effect === first.effect) ? first.effect : undefined;
    toasts.show({
      message: changes.length === 1 ? singleMessage(first, direction) : severalMessage(changes, direction, effect),
      icon: direction === "undo" ? IconUndo2 : IconRedo2,
      tone: (effect === undefined ? undefined : EFFECT_TONES[effect]) ?? "neutral",
      action: showAction(changes),
    });
  }

  return { announce };
});
