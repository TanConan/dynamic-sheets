import { watchEffect } from "vue";

import { useSettingsStore, type Theme } from "@/stores/settings-store";

const COLOR_SCHEMES: Record<Theme, string> = {
  system: "light dark",
  light: "light",
  dark: "dark",
};

export function useEditorTheme() {
  const settings = useSettingsStore();

  watchEffect(() => {
    document.documentElement.style.colorScheme = COLOR_SCHEMES[settings.editorTheme];
  });
}
