import { computed } from "vue";

import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { ScriptError } from "@/script";
import { useScriptStore } from "@/stores/script-store";

export function useFieldErrors(elementId: () => string) {
  const script = useScriptStore();
  const errorMessage = useScriptErrorMessage();

  const errors = computed(() => script.fieldErrorsOf(elementId()));

  function message(fieldErrors: readonly ScriptError[] | undefined) {
    return fieldErrors === undefined || fieldErrors.length === 0 ? undefined : fieldErrors.map(errorMessage).join(" · ");
  }

  return { errors, message };
}
