import { computed, ref } from "vue";

export function useDraft(stored: () => string, commit: (value: string) => void) {
  const draft = ref<string>();

  const value = computed({
    get: () => draft.value ?? stored(),
    set: (next: string) => {
      draft.value = next;
    },
  });

  function apply() {
    const pending = draft.value;
    draft.value = undefined;
    if (pending !== undefined) {
      commit(pending);
    }
  }

  return { value, apply };
}
