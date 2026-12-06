import { usePreferredDark } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { z } from "zod";

export const THEMES = ["system", "light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

const themeSchema = z.enum(THEMES);

export const useSettingsStore = defineStore(
  "settings",
  () => {
    const autosave = ref(true);
    const editorTheme = ref<Theme>("system");
    const sheetTheme = ref<Theme>("light");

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

    function sanitize() {
      autosave.value = z.boolean().catch(true).parse(autosave.value);
      editorTheme.value = themeSchema.catch("system").parse(editorTheme.value);
      sheetTheme.value = themeSchema.catch("light").parse(sheetTheme.value);
    }

    return { autosave, editorTheme, sheetTheme, sheetDark, setAutosave, setEditorTheme, setSheetTheme, sanitize };
  },
  {
    persist: {
      pick: ["autosave", "editorTheme", "sheetTheme"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);
