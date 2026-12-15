import { computed } from "vue";

import { useScriptErrorsMessage } from "@/composables/use-script-error-message";
import { useScriptStore } from "@/stores/script-store";

export function useFieldErrors(elementId: () => string) {
  const script = useScriptStore();
  const message = useScriptErrorsMessage();

  const errors = computed(() => script.fieldErrorsOf(elementId()));

  return { errors, message };
}
