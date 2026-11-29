import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";

import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

export const MAX_HISTORY_STEPS = 100;

export const useHistoryStore = defineStore("history", () => {
  const sheetStore = useSheetStore();
  const editor = useEditorStore();

  const past = shallowRef<readonly string[]>([]);
  const future = shallowRef<readonly string[]>([]);
  let present = sheetStore.snapshot();

  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  watch(() => sheetStore.sheet, clear);

  function commit() {
    const next = sheetStore.snapshot();
    if (next === present) {
      return;
    }
    past.value = [...past.value, present].slice(-MAX_HISTORY_STEPS);
    future.value = [];
    present = next;
  }

  function clear() {
    past.value = [];
    future.value = [];
    present = sheetStore.snapshot();
  }

  function undo() {
    editor.finishEditing();
    commit();
    const previous = past.value.at(-1);
    if (previous !== undefined) {
      past.value = past.value.slice(0, -1);
      future.value = [...future.value, present];
      travelTo(previous);
    }
  }

  function redo() {
    editor.finishEditing();
    commit();
    const next = future.value.at(-1);
    if (next !== undefined) {
      future.value = future.value.slice(0, -1);
      past.value = [...past.value, present];
      travelTo(next);
    }
  }

  function travelTo(snapshot: string) {
    present = snapshot;
    sheetStore.restore(snapshot);
  }

  return { canUndo, canRedo, commit, undo, redo };
});
