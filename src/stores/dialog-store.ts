import { defineStore } from "pinia";
import { ref, watch } from "vue";

import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

export type DialogRequest =
  | { kind: "element"; elementId: string }
  | { kind: "sheet-settings" }
  | { kind: "variables" }
  | { kind: "open" }
  | { kind: "save-target" }
  | { kind: "leave-sheet" };

export type DialogKind = DialogRequest["kind"];

const EDITING_DIALOGS: readonly DialogKind[] = ["element", "sheet-settings"];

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

  function hasChanges() {
    return isEditing() && history.hasUncommittedChanges();
  }

  function done() {
    close();
  }

  function requestClose() {
    if (hasChanges()) {
      confirmingDiscard.value = true;
    } else {
      close();
    }
  }

  function discardChanges() {
    if (isEditing()) {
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
