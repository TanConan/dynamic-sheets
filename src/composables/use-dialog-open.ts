import { useOpenModel } from "@/composables/use-open-model";
import { useDialogStore, type DialogKind } from "@/stores/dialog-store";

export function useDialogOpen(kind: DialogKind) {
  const dialogs = useDialogStore();
  return useOpenModel(
    () => dialogs.isOpen(kind),
    () => dialogs.requestClose(),
  );
}
