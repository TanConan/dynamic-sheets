<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { LOCATION_ICONS } from "@/components/ui/location-icons";
import { useGoogleAuthStore } from "@/stores/google-auth-store";
import { usePersistenceStore } from "@/stores/persistence-store";
import { THEMES, useSettingsStore, type Theme } from "@/stores/settings-store";
import IconLogOut from "~icons/lucide/log-out";
import IconMonitor from "~icons/lucide/monitor";
import IconMoon from "~icons/lucide/moon";
import IconSun from "~icons/lucide/sun";

const THEME_ICONS = { system: IconMonitor, light: IconSun, dark: IconMoon } as const;

const { t } = useI18n();
const settings = useSettingsStore();
const googleAuth = useGoogleAuthStore();
const persistence = usePersistenceStore();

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
    <FieldGroup v-if="googleAuth.configured" :legend="t('settingsDialog.googleDrive')">
      <p class="app-settings__account">
        {{ googleAuth.email === null ? t("settingsDialog.driveNotConnected") : t("settingsDialog.driveConnected", { email: googleAuth.email }) }}
      </p>
      <AppButton v-if="googleAuth.connected" class="app-settings__account-action" :icon="IconLogOut" @click="persistence.signOutOfDrive">
        {{ t("settingsDialog.driveSignOut") }}
      </AppButton>
      <AppButton v-else class="app-settings__account-action" :icon="LOCATION_ICONS.drive" @click="googleAuth.signIn">
        {{ t("settingsDialog.driveSignIn") }}
      </AppButton>
    </FieldGroup>
  </div>
</template>

<style lang="scss" scoped>
// The app settings apply immediately and belong to this browser, not to the sheet.
.app-settings {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

.app-settings__account {
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.app-settings__account-action {
  justify-self: start;
}
</style>
