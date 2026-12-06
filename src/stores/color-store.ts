import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { colorKeyProblem, isThemeColorKey, NEW_COLOR_LIGHT, newColorKey } from "@/model/sheet-colors";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

export const useColorStore = defineStore("color", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();

  const isEditing = ref(false);
  const editedKey = ref<string | null>(null);
  const key = ref("");
  const light = ref(NEW_COLOR_LIGHT);
  const dark = ref<string | undefined>(undefined);

  const isAdding = computed(() => editedKey.value === null);
  const isTheme = computed(() => editedKey.value !== null && isThemeColorKey(editedKey.value));
  const problem = computed(() => (isEditing.value ? colorKeyProblem(sheetStore.colors, key.value, editedKey.value ?? undefined) : undefined));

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

  function add() {
    isEditing.value = true;
    editedKey.value = null;
    key.value = newColorKey(sheetStore.colors);
    light.value = NEW_COLOR_LIGHT;
    dark.value = undefined;
  }

  function cancel() {
    isEditing.value = false;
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
      history.commit(undefined, renamed ? { renames: [{ tab: "colors", from: current, to: key.value }] } : undefined);
    }
    isEditing.value = false;
  }

  function remove() {
    const current = editedKey.value;
    if (!isEditing.value || current === null || isThemeColorKey(current)) {
      return;
    }
    sheetStore.removeColor(current);
    history.commit();
    isEditing.value = false;
  }

  function move(colorKey: string, index: number) {
    sheetStore.moveColor(colorKey, index);
    history.commit(undefined, { moves: [{ tab: "colors", key: colorKey }] });
  }

  return { isEditing, editedKey, key, light, dark, isAdding, isTheme, problem, edit, add, cancel, save, remove, move };
});
