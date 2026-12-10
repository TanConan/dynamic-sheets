import { usePreferredDark } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { z } from "zod";

export const THEMES = ["system", "light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

export const MIN_DIALOG_HEIGHT = 256;

const themeSchema = z.enum(THEMES);

const dialogHeightSchema = z.number().min(MIN_DIALOG_HEIGHT);

export const useSettingsStore = defineStore(
  "settings",
  () => {
    const autosave = ref(true);
    const editorTheme = ref<Theme>("system");
    const sheetTheme = ref<Theme>("light");
    const dialogHeight = ref<number | null>(null);
    const dialogHeights = ref<Record<string, number>>({});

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

    function dialogHeightOf(key?: string) {
      return key === undefined ? dialogHeight.value : (dialogHeights.value[key] ?? null);
    }

    function setDialogHeight(height: number, key?: string) {
      const next = Math.max(MIN_DIALOG_HEIGHT, Math.round(height));
      if (key === undefined) {
        dialogHeight.value = next;
      } else {
        dialogHeights.value = { ...dialogHeights.value, [key]: next };
      }
    }

    function sanitize() {
      autosave.value = z.boolean().catch(true).parse(autosave.value);
      editorTheme.value = themeSchema.catch("system").parse(editorTheme.value);
      sheetTheme.value = themeSchema.catch("light").parse(sheetTheme.value);
      dialogHeight.value = dialogHeightSchema.nullable().catch(null).parse(dialogHeight.value);
      const storedHeights = z.record(z.string(), z.unknown()).catch({}).parse(dialogHeights.value);
      dialogHeights.value = Object.fromEntries(
        Object.entries(storedHeights).flatMap(([key, height]) => {
          const parsed = dialogHeightSchema.safeParse(height);
          return parsed.success ? [[key, parsed.data]] : [];
        }),
      );
    }

    return {
      autosave,
      editorTheme,
      sheetTheme,
      sheetDark,
      dialogHeight,
      dialogHeights,
      dialogHeightOf,
      setAutosave,
      setEditorTheme,
      setSheetTheme,
      setDialogHeight,
      sanitize,
    };
  },
  {
    persist: {
      pick: ["autosave", "editorTheme", "sheetTheme", "dialogHeight", "dialogHeights"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);
