import { useI18n } from "vue-i18n";

import type { KeyProblem } from "@/model/names";
import type { IconKeyProblem } from "@/model/sheet-icons";

export type KeyedResource = "color" | "icon" | "image" | "table" | "style" | "column" | "group";

export function useKeyProblemMessage() {
  const { t } = useI18n();
  return (problem: KeyProblem | IconKeyProblem | undefined, resource: KeyedResource, key: string) => {
    if (problem === undefined) {
      return undefined;
    }
    return problem === "taken" ? t(`keyProblems.taken.${resource}`, { key }) : t(`keyProblems.${problem}`, { key });
  };
}
