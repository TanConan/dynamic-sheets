import { useI18n } from "vue-i18n";

import { lineNumberAt, type ScriptError } from "@/script";

export function useScriptErrorMessage() {
  const { t } = useI18n();
  return (error: ScriptError) => t(`script.errors.${error.code}`, error.params);
}

export function useScriptErrorsMessage() {
  const errorMessage = useScriptErrorMessage();
  return (errors: readonly ScriptError[] | undefined) => (errors === undefined || errors.length === 0 ? undefined : errors.map(errorMessage).join(" · "));
}

export function useFunctionErrorMessage() {
  const { t } = useI18n();
  const errorMessage = useScriptErrorMessage();
  return (body: string, error: ScriptError) => {
    const message = errorMessage(error);
    return error.span === undefined ? message : t("script.errorAtLine", { line: lineNumberAt(body, error.span.start), message });
  };
}
