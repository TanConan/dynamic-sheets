import { defineStore } from "pinia";
import { ref, watch } from "vue";

import type { ElementField } from "@/model/elements";
import type { ResourceTab } from "@/model/resources";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

export interface FieldFocus {
  field: ElementField;
  caret?: number;
}

export type DialogRequest =
  | { kind: "element"; elementId: string; focus?: FieldFocus }
  | { kind: "sheet-settings" }
  | { kind: "resources"; tab?: ResourceTab; highlight?: readonly string[] }
  | { kind: "paste-resources" }
  | { kind: "open" }
  | { kind: "save-target" }
  | { kind: "leave-sheet" };

export type DialogKind = DialogRequest["kind"];

const EDITING_DIALOGS: readonly DialogKind[] = ["element", "sheet-settings"];
const REVERTING_DIALOGS: readonly DialogKind[] = ["paste-resources"];

export const useDialogStore = defineStore("dialog", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();

  const current = ref<DialogRequest | null>(null);
  const confirmingDiscard = ref(false);

  function open(request: DialogRequest) {
    current.value = request;
    confirmingDiscard.value = false;
  }

  function close() {
    current.value = null;
    confirmingDiscard.value = false;
    history.commit();
  }

  function isEditing() {
    return current.value !== null && EDITING_DIALOGS.includes(current.value.kind);
  }

  function isReverting() {
    return current.value !== null && REVERTING_DIALOGS.includes(current.value.kind);
  }

  function hasChanges() {
    return isEditing() && history.hasUncommittedChanges();
  }

  function done() {
    close();
  }

  function requestClose() {
    if (isReverting()) {
      discardChanges();
    } else if (hasChanges()) {
      confirmingDiscard.value = true;
    } else {
      close();
    }
  }

  function discardChanges() {
    if (isEditing() || isReverting()) {
      history.revert();
    }
    close();
  }

  function keepEditing() {
    confirmingDiscard.value = false;
  }

  function isOpen(kind: DialogKind) {
    return current.value?.kind === kind;
  }

  watch(
    () => sheetStore.elements.map((element) => element.id),
    (ids) => {
      if (current.value?.kind === "element" && !ids.includes(current.value.elementId)) {
        close();
      }
    },
  );

  return { current, confirmingDiscard, open, close, done, requestClose, discardChanges, keepEditing, hasChanges, isOpen };
});
