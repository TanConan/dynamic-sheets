<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import AppSettings from "@/components/dialogs/settings/AppSettings.vue";
import PageSettings from "@/components/dialogs/settings/PageSettings.vue";
import PagesSettings from "@/components/dialogs/settings/PagesSettings.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { SETTINGS_TABS, useDialogStore, type SettingsTab } from "@/stores/dialog-store";
import IconFile from "~icons/lucide/file";
import IconFiles from "~icons/lucide/files";
import IconMonitorCog from "~icons/lucide/monitor-cog";

const TAB_ICONS = { page: IconFile, pages: IconFiles, app: IconMonitorCog } as const;

const { t } = useI18n();
const dialogs = useDialogStore();

const open = useDialogOpen("settings");
const tab = ref<SettingsTab>("page");
const highlight = ref<readonly string[]>();

const tabs = computed<ChoiceOption<SettingsTab>[]>(() =>
  SETTINGS_TABS.map((value) => ({ value, label: t(`settingsDialog.tabs.${value}`), icon: TAB_ICONS[value] })),
);

watch(
  () => dialogs.current,
  (request) => {
    if (request?.kind !== "settings") {
      highlight.value = undefined;
      return;
    }
    if (request.tab !== undefined) {
      tab.value = request.tab;
    }
    highlight.value = request.highlight;
  },
);
</script>

<template>
  <AppDialog v-model:open="open" v-model:tab="tab" :title="t('settingsDialog.title')" :tabs="tabs" :tabs-label="t('settingsDialog.tabList')">
    <PageSettings v-if="tab === 'page'" :highlight="highlight" />
    <PagesSettings v-else-if="tab === 'pages'" :highlight="highlight" />
    <AppSettings v-else />

    <template #footer>
      <AppButton variant="primary" @click="dialogs.close">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>
