import { computed } from "vue";

export function useOpenModel(isOpen: () => boolean, close: () => void) {
  return computed({
    get: isOpen,
    set: (open: boolean) => {
      if (!open) {
        close();
      }
    },
  });
}
