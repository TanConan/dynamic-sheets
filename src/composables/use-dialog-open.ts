import { computed } from "vue";

import { useDialogStore, type DialogKind } from "@/stores/dialog-store";

export function useDialogOpen(kind: DialogKind) {
  const dialogs = useDialogStore();
  return computed({
    get: () => dialogs.isOpen(kind),
    set: (open: boolean) => {
      if (!open) {
        dialogs.requestClose();
      }
    },
  });
}
