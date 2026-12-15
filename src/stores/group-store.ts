import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { uniqueName } from "@/model/names";
import { createGroup, groupKeyProblem, NEW_GROUP_KEY } from "@/model/sheet-groups";
import { useEditedResource } from "@/stores/edited-resource";
import { useHistoryStore } from "@/stores/history-store";
import { GROUP_TAB, useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export type EditGroupHost = "resources" | "sheet";

export const useGroupStore = defineStore("group", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();

  const host = ref<EditGroupHost | null>(null);
  const editedKey = ref<string | null>(null);
  const namedGroupId = ref<string | null>(null);
  const key = ref("");
  const visibleWhen = ref("");

  const isEditing = computed(() => host.value !== null);

  const { confirmingRemoval, isAdding, editedUses, usesOf, commitUpdate, remove, confirmRemove, cancelRemove, move } = useEditedResource({
    subject: "groups",
    referenceTab: GROUP_TAB,
    editedKey,
    isEditing,
    removeFromSheet: sheetStore.removeGroup,
    moveInSheet: sheetStore.moveGroup,
    close: () => {
      host.value = null;
    },
  });

  const isNaming = computed(() => isAdding.value && namedGroupId.value !== null);
  const keyProblem = computed(() => (isEditing.value ? groupKeyProblem(sheetStore.groups, key.value, editedKey.value ?? undefined) : undefined));
  const canSave = computed(() => keyProblem.value === undefined);
  const conditionErrors = computed(() => (isEditing.value ? script.conditionErrorsOf(visibleWhen.value) : []));

  function open(nextHost: EditGroupHost, groupKey: string | null, groupId: string | null, condition: string) {
    host.value = nextHost;
    editedKey.value = groupKey;
    namedGroupId.value = groupId;
    key.value = groupKey ?? "";
    visibleWhen.value = condition;
    confirmingRemoval.value = false;
  }

  function edit(groupKey: string, nextHost: EditGroupHost = "resources") {
    const group = sheetStore.findGroup(groupKey);
    if (group !== undefined) {
      open(nextHost, group.key, null, group.visibleWhen);
    }
  }

  function editById(groupId: string, nextHost: EditGroupHost = "sheet") {
    const group = sheetStore.findGroupById(groupId);
    if (group !== undefined) {
      edit(group.key, nextHost);
    } else if (sheetStore.membersOfGroup(groupId).length > 0) {
      open(nextHost, null, groupId, "");
    }
  }

  function add(nextHost: EditGroupHost = "resources") {
    open(nextHost, null, null, "");
    key.value = uniqueName(
      NEW_GROUP_KEY,
      sheetStore.groups.map((group) => group.key),
    );
  }

  function cancel() {
    host.value = null;
    confirmingRemoval.value = false;
  }

  function save() {
    const current = editedKey.value;
    if (!isEditing.value || !canSave.value) {
      return;
    }
    if (current === null) {
      sheetStore.addGroup({ ...createGroup(key.value, visibleWhen.value), ...(namedGroupId.value === null ? {} : { id: namedGroupId.value }) });
      history.commit();
    } else {
      sheetStore.updateGroup(current, { key: key.value, visibleWhen: visibleWhen.value });
      commitUpdate(current, key.value);
    }
    host.value = null;
  }

  return {
    host,
    isEditing,
    editedKey,
    key,
    visibleWhen,
    confirmingRemoval,
    editedUses,
    isAdding,
    isNaming,
    keyProblem,
    canSave,
    conditionErrors,
    usesOf,
    edit,
    editById,
    add,
    cancel,
    save,
    remove,
    confirmRemove,
    cancelRemove,
    move,
  };
});
