import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { colorKeyProblem, isThemeColorKey, NEW_COLOR_LIGHT, newColorKey } from "@/model/sheet-colors";
import { referenceTarget } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export const useColorStore = defineStore("color", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();
  const script = useScriptStore();

  const isEditing = ref(false);
  const editedKey = ref<string | null>(null);
  const key = ref("");
  const light = ref(NEW_COLOR_LIGHT);
  const dark = ref<string | undefined>(undefined);
  const confirmingRemoval = ref(false);

  const isAdding = computed(() => editedKey.value === null);
  const isTheme = computed(() => editedKey.value !== null && isThemeColorKey(editedKey.value));
  const editedUses = computed(() => (editedKey.value === null ? [] : usesOf(editedKey.value)));
  const problem = computed(() => (isEditing.value ? colorKeyProblem(sheetStore.colors, key.value, editedKey.value ?? undefined) : undefined));

  function usesOf(colorKey: string) {
    return script.usesOf(referenceTarget("color", colorKey));
  }

  function edit(colorKey: string) {
    const color = sheetStore.findColor(colorKey);
    if (color === undefined) {
      return;
    }
    isEditing.value = true;
    editedKey.value = color.key;
    key.value = color.key;
    light.value = color.light;
    dark.value = color.dark;
  }

  function add(colorKey?: string) {
    isEditing.value = true;
    editedKey.value = null;
    key.value = colorKey ?? newColorKey(sheetStore.colors);
    light.value = NEW_COLOR_LIGHT;
    dark.value = undefined;
  }

  function cancel() {
    isEditing.value = false;
    confirmingRemoval.value = false;
  }

  function save() {
    const current = editedKey.value;
    if (!isEditing.value || problem.value !== undefined) {
      return;
    }
    const color = { key: key.value, light: light.value, dark: dark.value };
    if (current === null) {
      sheetStore.addColor(color);
      history.commit();
    } else {
      sheetStore.updateColor(current, color);
      const renamed = !isThemeColorKey(current) && key.value !== current;
      history.commit(undefined, renamed ? { renames: [{ subject: "colors", from: current, to: key.value }] } : undefined);
    }
    isEditing.value = false;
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
    if (!isEditing.value || current === null || isThemeColorKey(current)) {
      return;
    }
    sheetStore.removeColor(current);
    history.commit();
    isEditing.value = false;
  }

  function cancelRemove() {
    confirmingRemoval.value = false;
  }

  function move(colorKey: string, index: number) {
    sheetStore.moveColor(colorKey, index);
    history.commit(undefined, { moves: [{ subject: "colors", key: colorKey }] });
  }

  return {
    isEditing,
    editedKey,
    key,
    light,
    dark,
    confirmingRemoval,
    editedUses,
    isAdding,
    isTheme,
    problem,
    usesOf,
    edit,
    add,
    cancel,
    save,
    remove,
    confirmRemove,
    cancelRemove,
    move,
  };
});
