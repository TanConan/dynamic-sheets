import { defineStore } from "pinia";
import { ref, watch } from "vue";

import type { ElementDialogTab, ElementField } from "@/model/elements";
import type { ResourceTab } from "@/model/resources";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

export interface FieldFocus {
  field: ElementField;
  caret?: number;
}

export const SETTINGS_TABS = ["page", "pages", "app"] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type DialogRequest =
  | { kind: "element"; elementId: string; focus?: FieldFocus; tab?: ElementDialogTab }
  | { kind: "settings"; tab?: SettingsTab; highlight?: readonly string[] }
  | { kind: "resources"; tab?: ResourceTab; highlight?: readonly string[] }
  | { kind: "paste-resources" }
  | { kind: "button-confirmation"; elementId: string }
  | { kind: "open" }
  | { kind: "save-target" }
  | { kind: "leave-sheet" }
  | { kind: "file-conflict" };

export type DialogKind = DialogRequest["kind"];

const REVERTING_DIALOGS: readonly DialogKind[] = ["paste-resources"];

export const useDialogStore = defineStore("dialog", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();

  const current = ref<DialogRequest | null>(null);

  function open(request: DialogRequest) {
    current.value = request;
  }

  function close() {
    current.value = null;
    history.commit();
  }

  function requestClose() {
    if (current.value !== null && REVERTING_DIALOGS.includes(current.value.kind)) {
      history.revert();
    }
    close();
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

  return { current, open, close, requestClose, isOpen };
});
