import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { variableNameProblem, type VariableNameProblem } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export const useVariableRenameStore = defineStore("variable-rename", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();

  const renaming = ref<string | null>(null);
  const lastRenamed = ref("");
  const name = ref("");

  const problem = computed(() => (renaming.value === null ? undefined : nameProblem(renaming.value, name.value)));

  function nameProblem(from: string, to: string): VariableNameProblem | undefined {
    return to === from ? undefined : variableNameProblem(to, (taken) => script.isDeclared(from) && script.isDeclared(taken));
  }

  function start(from: string) {
    renaming.value = from;
    lastRenamed.value = from;
    name.value = from;
  }

  function cancel() {
    renaming.value = null;
  }

  function confirm() {
    const from = renaming.value;
    if (from === null || problem.value !== undefined) {
      return;
    }
    if (name.value !== from) {
      sheetStore.renameVariable(from, name.value);
      history.commit(undefined, { renames: [{ tab: "variables", from, to: name.value }] });
    }
    renaming.value = null;
  }

  return { renaming, lastRenamed, name, problem, nameProblem, start, cancel, confirm };
});
