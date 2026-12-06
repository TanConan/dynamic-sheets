import { useI18n } from "vue-i18n";

import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { VariableNameProblem } from "@/script";

export function useVariableNameMessage() {
  const { t } = useI18n();
  const errorMessage = useScriptErrorMessage();
  return (problem: VariableNameProblem, name: string) => {
    if (problem === "required") {
      return t("variableName.required");
    }
    return problem === "taken" ? t("variableName.taken", { name }) : errorMessage(problem);
  };
}
