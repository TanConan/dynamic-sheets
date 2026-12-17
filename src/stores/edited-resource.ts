import { computed, ref, type Ref } from "vue";

import { referenceTarget } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";

interface EditedResource {
  subject: "colors" | "icons" | "images" | "tables" | "styles" | "groups" | "functions";
  referenceTab: "color" | "icon" | "image" | "table" | "style" | "group" | "function";
  editedKey: Readonly<Ref<string | null>>;
  isEditing: Readonly<Ref<boolean>>;
  removeFromSheet: (key: string) => void;
  moveInSheet: (key: string, index: number) => void;
  close: () => void;
}

export function useEditedResource({ subject, referenceTab, editedKey, isEditing, removeFromSheet, moveInSheet, close }: EditedResource) {
  const history = useHistoryStore();
  const script = useScriptStore();

  const confirmingRemoval = ref(false);
  const isAdding = computed(() => editedKey.value === null);
  const editedUses = computed(() => (editedKey.value === null ? [] : usesOf(editedKey.value)));

  function usesOf(key: string) {
    return script.usesOf(referenceTarget(referenceTab, key));
  }

  function commitUpdate(from: string, to: string) {
    history.commit(undefined, from === to ? undefined : { renames: [{ subject, from, to }] });
  }

  function remove() {
    if (editedUses.value.length > 0) {
      confirmingRemoval.value = true;
    } else {
      confirmRemove();
    }
  }

  function confirmRemove() {
    const current = editedKey.value;
    confirmingRemoval.value = false;
    if (!isEditing.value || current === null) {
      return;
    }
    removeFromSheet(current);
    history.commit();
    close();
  }

  function cancelRemove() {
    confirmingRemoval.value = false;
  }

  function move(key: string, index: number) {
    moveInSheet(key, index);
    history.commit(undefined, { moves: [{ subject, key }] });
  }

  return { confirmingRemoval, isAdding, editedUses, usesOf, commitUpdate, remove, confirmRemove, cancelRemove, move };
}
