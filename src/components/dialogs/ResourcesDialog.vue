<script lang="ts" setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { RESOURCE_TABS, resourceTabInfo, type ResourceTab } from "@/components/dialogs/resources/resource-tabs";
import PlaceholderTab from "@/components/dialogs/resources/PlaceholderTab.vue";
import VariablesTab from "@/components/dialogs/resources/VariablesTab.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { useDialogStore } from "@/stores/dialog-store";

const { t } = useI18n();
const dialogs = useDialogStore();

const open = useDialogOpen("resources");
const tab = ref<ResourceTab>("variables");
const query = ref("");

const tabs = computed<ChoiceOption<ResourceTab>[]>(() =>
  RESOURCE_TABS.map((value) => ({ value, label: t(`resourcesDialog.tabs.${value}`), icon: resourceTabInfo[value].icon })),
);
</script>

<template>
  <AppDialog
    v-model:open="open"
    v-model:search="query"
    v-model:tab="tab"
    guarded
    :title="t('resourcesDialog.title')"
    size="lg"
    :search-label="t('resourcesDialog.search')"
    :tabs="tabs"
    :tabs-label="t('resourcesDialog.tabList')"
    @close-request="dialogs.requestClose"
  >
    <VariablesTab v-if="tab === 'variables'" :query="query" />
    <PlaceholderTab v-else :icon="resourceTabInfo[tab].icon" />

    <template #footer>
      <AppButton variant="primary" @click="dialogs.done">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>
