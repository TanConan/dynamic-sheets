import { defineStore } from "pinia";
import { ref, watch } from "vue";

import { useSheetStore } from "@/stores/sheet-store";

export type DialogRequest = { kind: "element"; elementId: string } | { kind: "sheet-settings" } | { kind: "variables" };

export type DialogKind = DialogRequest["kind"];

export const useDialogStore = defineStore("dialog", () => {
  const sheetStore = useSheetStore();

  const current = ref<DialogRequest | null>(null);

  function open(request: DialogRequest) {
    current.value = request;
  }

  function close() {
    current.value = null;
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

  return { current, open, close, isOpen };
});
