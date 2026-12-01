import { useEventListener } from "@vueuse/core";

import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import { useDialogStore } from "@/stores/dialog-store";
import { usePersistenceStore } from "@/stores/persistence-store";

export function useFileShortcuts() {
  const persistence = usePersistenceStore();
  const dialogs = useDialogStore();

  useEventListener(window, "keydown", (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (!hasCommandModifier(event) || event.altKey || (key !== "s" && key !== "o")) {
      return;
    }
    event.preventDefault();
    if (dialogs.current !== null || !persistence.ready) {
      return;
    }
    if (key === "o") {
      void persistence.showOpenDialog();
    } else if (event.shiftKey) {
      void persistence.saveAs();
    } else {
      void persistence.save();
    }
  });
}
