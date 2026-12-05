<script lang="ts" setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { RESOURCE_TABS, resourceTabInfo, type ResourceTab } from "@/components/dialogs/resources/resource-tabs";
import VariablesTab from "@/components/dialogs/resources/VariablesTab.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import AppTabs from "@/components/ui/AppTabs.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { useDialogStore } from "@/stores/dialog-store";

const { t } = useI18n();
const dialogs = useDialogStore();

const open = useDialogOpen("resources");
const tab = ref<ResourceTab>("variables");

const tabs = computed<ChoiceOption<ResourceTab>[]>(() =>
  RESOURCE_TABS.map((value) => ({ value, label: t(`resourcesDialog.tabs.${value}`), icon: resourceTabInfo[value].icon })),
);
</script>

<template>
  <AppDialog v-model:open="open" guarded :title="t('resourcesDialog.title')" size="lg" @close-request="dialogs.requestClose">
    <AppTabs v-model="tab" class="resources-dialog__tabs" :label="t('resourcesDialog.tabList')" :tabs="tabs">
      <VariablesTab v-if="tab === 'variables'" />
    </AppTabs>

    <template #footer>
      <AppButton variant="primary" @click="dialogs.done">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
// The tab bar starts right at the top edge of the dialog body (where it sticks), so it never moves while scrolling.
.resources-dialog__tabs {
  margin-top: var(--sticky-top);
}
</style>
