import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";

import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

export const MAX_HISTORY_STEPS = 100;
export const MERGE_WINDOW = 2000;

export const useHistoryStore = defineStore("history", () => {
  const sheetStore = useSheetStore();
  const editor = useEditorStore();

  const past = shallowRef<readonly string[]>([]);
  const future = shallowRef<readonly string[]>([]);
  const present = shallowRef(sheetStore.snapshot());
  let lastStep: { mergeKey: string; at: number } | undefined;

  const committed = computed(() => present.value);
  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  watch(() => sheetStore.sheet, clear, { flush: "sync" });

  function commit(mergeKey?: string) {
    const next = sheetStore.snapshot();
    if (next === present.value) {
      return;
    }
    const now = Date.now();
    const merging = mergeKey !== undefined && lastStep?.mergeKey === mergeKey && now - lastStep.at < MERGE_WINDOW;
    const previous = present.value;
    present.value = next;
    if (merging && past.value.at(-1) === next) {
      past.value = past.value.slice(0, -1);
      lastStep = undefined;
      return;
    }
    if (!merging) {
      past.value = [...past.value, previous].slice(-MAX_HISTORY_STEPS);
      future.value = [];
    }
    lastStep = mergeKey === undefined ? undefined : { mergeKey, at: now };
  }

  function hasUncommittedChanges() {
    return sheetStore.snapshot() !== present.value;
  }

  function revert() {
    sheetStore.restore(present.value);
  }

  function clear() {
    past.value = [];
    future.value = [];
    present.value = sheetStore.snapshot();
    lastStep = undefined;
  }

  function undo() {
    editor.finishEditing();
    commit();
    const previous = past.value.at(-1);
    if (previous !== undefined) {
      past.value = past.value.slice(0, -1);
      future.value = [...future.value, present.value];
      travelTo(previous);
    }
  }

  function redo() {
    editor.finishEditing();
    commit();
    const next = future.value.at(-1);
    if (next !== undefined) {
      future.value = future.value.slice(0, -1);
      past.value = [...past.value, present.value];
      travelTo(next);
    }
  }

  function travelTo(snapshot: string) {
    lastStep = undefined;
    present.value = snapshot;
    sheetStore.restore(snapshot);
  }

  return { canUndo, canRedo, committed, commit, hasUncommittedChanges, revert, undo, redo };
});
