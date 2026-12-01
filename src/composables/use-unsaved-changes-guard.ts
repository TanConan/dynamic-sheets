import { useEventListener } from "@vueuse/core";

import { usePersistenceStore } from "@/stores/persistence-store";

export function useUnsavedChangesGuard() {
  const persistence = usePersistenceStore();

  useEventListener(window, "beforeunload", (event: BeforeUnloadEvent) => {
    if (persistence.hasUnsavedChanges()) {
      event.preventDefault();
    }
  });
  useEventListener(document, "visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      void persistence.flush();
    }
  });
}
