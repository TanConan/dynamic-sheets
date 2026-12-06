<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import CheckboxField from "@/components/ui/CheckboxField.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { THEMES, useSettingsStore, type Theme } from "@/stores/settings-store";
import IconMonitor from "~icons/lucide/monitor";
import IconMoon from "~icons/lucide/moon";
import IconSun from "~icons/lucide/sun";

const THEME_ICONS = { system: IconMonitor, light: IconSun, dark: IconMoon } as const;

const { t } = useI18n();
const settings = useSettingsStore();

const themeOptions = computed<ChoiceOption<Theme>[]>(() =>
  THEMES.map((value) => ({ value, label: t(`settingsDialog.themes.${value}`), icon: THEME_ICONS[value] })),
);

const editorTheme = computed({
  get: () => settings.editorTheme,
  set: (theme: Theme) => settings.setEditorTheme(theme),
});

const sheetTheme = computed({
  get: () => settings.sheetTheme,
  set: (theme: Theme) => settings.setSheetTheme(theme),
});

const autosave = computed({
  get: () => settings.autosave,
  set: (enabled: boolean) => settings.setAutosave(enabled),
});
</script>

<template>
  <div class="app-settings">
    <FieldGroup :legend="t('settingsDialog.appearance')">
      <ChoiceField v-model="editorTheme" :label="t('settingsDialog.editorTheme')" :options="themeOptions" />
      <ChoiceField v-model="sheetTheme" :label="t('settingsDialog.sheetTheme')" :options="themeOptions" />
    </FieldGroup>
    <FieldGroup :legend="t('settingsDialog.saving')">
      <CheckboxField v-model="autosave" :label="t('file.autosave')" :hint="t('settingsDialog.autosaveHint')" variant="switch" />
    </FieldGroup>
  </div>
</template>

<style lang="scss" scoped>
// The app settings apply immediately and belong to this browser, not to the sheet.
.app-settings {
  @include flex(column, flex-start, stretch, var(--space-xl));
}
</style>
