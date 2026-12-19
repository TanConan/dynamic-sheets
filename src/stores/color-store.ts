import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { colorKeyProblem, isThemeColorKey, NEW_COLOR_LIGHT, newColorKey, themeColorDefault } from "@/model/sheet-colors";
import { useEditedResource } from "@/stores/edited-resource";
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

  const { confirmingRemoval, isAdding, editedUses, usesOf, commitUpdate, remove, confirmRemove, cancelRemove, move } = useEditedResource({
    subject: "colors",
    referenceTab: "color",
    editedKey,
    isEditing,
    removeFromSheet: sheetStore.removeColor,
    moveInSheet: sheetStore.moveColor,
    close: () => {
      isEditing.value = false;
    },
  });

  const isTheme = computed(() => editedKey.value !== null && isThemeColorKey(editedKey.value));
  const keyProblem = computed(() => (isEditing.value ? colorKeyProblem(sheetStore.colors, key.value, editedKey.value ?? undefined) : undefined));
  const canSave = computed(() => keyProblem.value === undefined);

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

  const isDefault = computed(() => {
    const current = editedKey.value;
    if (current === null || !isThemeColorKey(current)) {
      return true;
    }
    const fallback = themeColorDefault(current);
    return light.value === fallback.light && dark.value === fallback.dark;
  });

  function resetToDefault() {
    const current = editedKey.value;
    if (current !== null && isThemeColorKey(current)) {
      const fallback = themeColorDefault(current);
      light.value = fallback.light;
      dark.value = fallback.dark;
    }
  }

  function cancel() {
    isEditing.value = false;
    confirmingRemoval.value = false;
  }

  function save() {
    const current = editedKey.value;
    if (!isEditing.value || !canSave.value) {
      return;
    }
    const color = { key: key.value, light: light.value, dark: dark.value };
    if (current === null) {
      sheetStore.addColor(color);
      history.commit();
    } else {
      sheetStore.updateColor(current, color);
      commitUpdate(current, isThemeColorKey(current) ? current : key.value);
    }
    isEditing.value = false;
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
    isDefault,
    keyProblem,
    canSave,
    usesOf,
    edit,
    add,
    cancel,
    resetToDefault,
    save,
    remove,
    confirmRemove,
    cancelRemove,
    move,
  };
});
