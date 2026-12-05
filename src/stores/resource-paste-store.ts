import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";

import { RESOURCE_KINDS } from "@/model/resource-kinds";
import {
  chooseForAll,
  commonChoice,
  defaultChoices,
  isChoiceAvailable,
  planResourcePaste,
  resolveResourcePaste,
  type ResourceChoice,
  type ResourceChoices,
  type ResourcePastePlan,
} from "@/model/resource-paste";
import { sheetResources, validResources, type ResourceContents } from "@/model/resources";
import { useDialogStore } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";

export const useResourcePasteStore = defineStore("resource-paste", () => {
  const sheetStore = useSheetStore();
  const dialogs = useDialogStore();

  const plan = shallowRef<ResourcePastePlan>({ entries: [] });
  const choices = ref<ResourceChoices>({});

  const allChoice = computed(() => commonChoice(plan.value, choices.value));
  const canAnyUseExisting = computed(() => plan.value.entries.some((entry) => isChoiceAvailable(entry, "existing")));

  function start(copied: ResourceContents) {
    plan.value = planResourcePaste(validResources(copied, RESOURCE_KINDS), sheetResources(sheetStore.sheet, RESOURCE_KINDS), RESOURCE_KINDS);
    choices.value = defaultChoices(plan.value);
    if (plan.value.entries.length === 0) {
      return false;
    }
    dialogs.open({ kind: "paste-resources" });
    return true;
  }

  function choose(entryId: string, choice: ResourceChoice) {
    const entry = plan.value.entries.find((candidate) => candidate.id === entryId);
    if (entry !== undefined && isChoiceAvailable(entry, choice)) {
      choices.value = { ...choices.value, [entryId]: choice };
    }
  }

  function chooseAll(choice: ResourceChoice) {
    choices.value = chooseForAll(plan.value, choices.value, choice);
  }

  function confirm() {
    const { added } = resolveResourcePaste(plan.value, choices.value, RESOURCE_KINDS);
    for (const resource of added) {
      RESOURCE_KINDS.find((kind) => kind.tab === resource.tab)?.add(sheetStore.sheet, resource.key, resource.content);
    }
    plan.value = { entries: [] };
    dialogs.close();
  }

  return { plan, choices, allChoice, canAnyUseExisting, start, choose, chooseAll, confirm };
});
