import { defineStore } from "pinia";
import { ref, watch } from "vue";

import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

export type DialogRequest = { kind: "element"; elementId: string } | { kind: "sheet-settings" } | { kind: "variables" };

export type DialogKind = DialogRequest["kind"];

const EDITING_DIALOGS: readonly DialogKind[] = ["element", "sheet-settings"];

export const useDialogStore = defineStore("dialog", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();

  const current = ref<DialogRequest | null>(null);
  const confirmingDiscard = ref(false);
  let saved: string | undefined;

  function open(request: DialogRequest, before: string = sheetStore.snapshot()) {
    current.value = request;
    confirmingDiscard.value = false;
    saved = EDITING_DIALOGS.includes(request.kind) ? before : undefined;
  }

  function close() {
    current.value = null;
    confirmingDiscard.value = false;
    saved = undefined;
    history.commit();
  }

  function hasChanges() {
    return saved !== undefined && sheetStore.snapshot() !== saved;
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
    if (saved !== undefined) {
      sheetStore.restore(saved);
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
