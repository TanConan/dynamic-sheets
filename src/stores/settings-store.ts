import { usePreferredDark } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { z } from "zod";

export const THEMES = ["system", "light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

export const MIN_DIALOG_HEIGHT = 256;

const themeSchema = z.enum(THEMES);

export const useSettingsStore = defineStore(
  "settings",
  () => {
    const autosave = ref(true);
    const editorTheme = ref<Theme>("system");
    const sheetTheme = ref<Theme>("light");
    const dialogHeight = ref<number | null>(null);

    const prefersDark = usePreferredDark();
    const sheetDark = computed(() => sheetTheme.value === "dark" || (sheetTheme.value === "system" && prefersDark.value));

    function setAutosave(enabled: boolean) {
      autosave.value = enabled;
    }

    function setEditorTheme(theme: Theme) {
      editorTheme.value = theme;
    }

    function setSheetTheme(theme: Theme) {
      sheetTheme.value = theme;
    }

    function setDialogHeight(height: number) {
      dialogHeight.value = Math.max(MIN_DIALOG_HEIGHT, Math.round(height));
    }

    function sanitize() {
      autosave.value = z.boolean().catch(true).parse(autosave.value);
      editorTheme.value = themeSchema.catch("system").parse(editorTheme.value);
      sheetTheme.value = themeSchema.catch("light").parse(sheetTheme.value);
      dialogHeight.value = z.number().min(MIN_DIALOG_HEIGHT).nullable().catch(null).parse(dialogHeight.value);
    }

    return {
      autosave,
      editorTheme,
      sheetTheme,
      sheetDark,
      dialogHeight,
      setAutosave,
      setEditorTheme,
      setSheetTheme,
      setDialogHeight,
      sanitize,
    };
  },
  {
    persist: {
      pick: ["autosave", "editorTheme", "sheetTheme", "dialogHeight"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);
