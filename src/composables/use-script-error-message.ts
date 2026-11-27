import { useI18n } from "vue-i18n";

import type { ScriptError } from "@/script";

export function useScriptErrorMessage() {
  const { t } = useI18n();
  return (error: ScriptError) => t(`script.errors.${error.code}`, error.params);
}
