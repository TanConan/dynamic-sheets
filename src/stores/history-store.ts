import { defineStore } from "pinia";
import { computed, shallowRef, watch } from "vue";

import type { ResourceNote } from "@/model/resource-changes";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useUndoToastStore } from "@/stores/undo-toast-store";

export const MAX_HISTORY_STEPS = 100;
export const MERGE_WINDOW = 2000;

interface Step {
  snapshot: string;
  note?: ResourceNote;
}

export type TravelDirection = "undo" | "redo";

export const useHistoryStore = defineStore("history", () => {
  const sheetStore = useSheetStore();
  const editor = useEditorStore();

  const past = shallowRef<readonly Step[]>([]);
  const future = shallowRef<readonly Step[]>([]);
  const present = shallowRef(sheetStore.snapshot());
  let lastStep: { mergeKey: string; at: number } | undefined;

  const committed = computed(() => present.value);
  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  watch(() => sheetStore.sheet, clear, { flush: "sync" });

  function commit(mergeKey?: string, note?: ResourceNote) {
    const next = sheetStore.snapshot();
    if (next === present.value) {
      return;
    }
    const now = Date.now();
    const merging = mergeKey !== undefined && lastStep?.mergeKey === mergeKey && now - lastStep.at < MERGE_WINDOW;
    const previous = present.value;
    present.value = next;
    if (merging && past.value.at(-1)?.snapshot === next) {
      past.value = past.value.slice(0, -1);
      lastStep = undefined;
      return;
    }
    if (!merging) {
      past.value = [...past.value, { snapshot: previous, note }].slice(-MAX_HISTORY_STEPS);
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
      future.value = [...future.value, { snapshot: present.value, note: previous.note }];
      travelTo(previous, "undo");
    }
  }

  function redo() {
    editor.finishEditing();
    commit();
    const next = future.value.at(-1);
    if (next !== undefined) {
      future.value = future.value.slice(0, -1);
      past.value = [...past.value, { snapshot: present.value, note: next.note }];
      travelTo(next, "redo");
    }
  }

  function travelTo({ snapshot, note }: Step, direction: TravelDirection) {
    const from = present.value;
    lastStep = undefined;
    present.value = snapshot;
    sheetStore.restore(snapshot);
    useUndoToastStore().announce(direction, from, snapshot, note ?? {});
  }

  return { canUndo, canRedo, committed, commit, hasUncommittedChanges, revert, undo, redo };
});
