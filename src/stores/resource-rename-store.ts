import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { RESOURCE_KINDS } from "@/model/resource-kinds";
import { isValidIdentifier, scriptError, variableNameProblem, type VariableNameProblem } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export type RenamedTab = "variables" | "functions" | "colors" | "icons" | "images" | "tables" | "styles";

interface Renaming {
  tab: RenamedTab;
  from: string;
}

export const useResourceRenameStore = defineStore("resource-rename", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();

  const renaming = ref<Renaming | null>(null);
  const last = ref<Renaming>({ tab: "variables", from: "" });
  const name = ref("");

  const problem = computed(() => (renaming.value === null ? undefined : nameProblem(renaming.value.tab, renaming.value.from, name.value)));

  function nameProblem(tab: RenamedTab, from: string, to: string): VariableNameProblem | undefined {
    if (to === from) {
      return undefined;
    }
    if (tab !== "variables") {
      return to === "" ? "required" : isValidIdentifier(to) ? undefined : scriptError("invalidName", { name: to });
    }
    return variableNameProblem(to, (taken) => script.isDeclared(from) && script.isDeclared(taken));
  }

  function start(tab: RenamedTab, from: string) {
    renaming.value = { tab, from };
    last.value = { tab, from };
    name.value = from;
  }

  function cancel() {
    renaming.value = null;
  }

  function confirm() {
    const current = renaming.value;
    if (current === null || problem.value !== undefined) {
      return;
    }
    const { tab, from } = current;
    if (name.value !== from && tab === "variables") {
      sheetStore.renameVariable(from, name.value);
      history.commit(undefined, { renames: [{ subject: tab, from, to: name.value }] });
    } else if (name.value !== from) {
      const kind = RESOURCE_KINDS.find((candidate) => candidate.tab === tab);
      if (kind !== undefined) {
        sheetStore.renameReferences({ kind: "references", tab: kind.referenceTab, names: new Map([[from, name.value]]) });
        history.commit();
      }
    }
    renaming.value = null;
  }

  return { renaming, last, name, problem, nameProblem, start, cancel, confirm };
});
