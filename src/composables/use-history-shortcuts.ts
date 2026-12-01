import { useEventListener } from "@vueuse/core";

import { ignoresEditorShortcuts } from "@/components/ui/interactive";
import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useHistoryStore } from "@/stores/history-store";

export function useHistoryShortcuts() {
  const history = useHistoryStore();
  const dialogs = useDialogStore();
  const design = useDesignStore();

  useEventListener(window, "keydown", (event: KeyboardEvent) => {
    if (event.defaultPrevented || dialogs.current !== null || design.gesture !== null || ignoresEditorShortcuts(event.target) || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    const command = hasCommandModifier(event);
    if (command && key === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        history.redo();
      } else {
        history.undo();
      }
    } else if (event.ctrlKey && !event.metaKey && !event.shiftKey && key === "y") {
      event.preventDefault();
      history.redo();
    }
  });
}
