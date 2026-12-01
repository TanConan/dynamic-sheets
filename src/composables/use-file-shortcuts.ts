import { useEventListener } from "@vueuse/core";

import { ignoresEditorShortcuts } from "@/components/ui/interactive";
import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import { useDialogStore } from "@/stores/dialog-store";
import { usePersistenceStore } from "@/stores/persistence-store";

export function useFileShortcuts() {
  const persistence = usePersistenceStore();
  const dialogs = useDialogStore();

  function isNewSheetShortcut(event: KeyboardEvent) {
    return event.code === "KeyN" && event.altKey && !event.shiftKey && !hasCommandModifier(event) && !ignoresEditorShortcuts(event.target);
  }

  function actionFor(event: KeyboardEvent): (() => Promise<unknown>) | undefined {
    if (isNewSheetShortcut(event)) {
      return persistence.newSheet;
    }
    if (!hasCommandModifier(event) || event.altKey) {
      return undefined;
    }
    const key = event.key.toLowerCase();
    if (key === "o") {
      return persistence.showOpenDialog;
    }
    if (key === "s") {
      return event.shiftKey ? persistence.saveAs : persistence.save;
    }
    return undefined;
  }

  useEventListener(window, "keydown", (event: KeyboardEvent) => {
    const action = actionFor(event);
    if (action === undefined) {
      return;
    }
    event.preventDefault();
    if (dialogs.current === null && persistence.ready) {
      void action();
    }
  });
}
