<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import ColorsTab from "@/components/dialogs/resources/ColorsTab.vue";
import FunctionsTab from "@/components/dialogs/resources/FunctionsTab.vue";
import IconsTab from "@/components/dialogs/resources/IconsTab.vue";
import ImagesTab from "@/components/dialogs/resources/ImagesTab.vue";
import GroupsTab from "@/components/dialogs/resources/GroupsTab.vue";
import StylesTab from "@/components/dialogs/resources/StylesTab.vue";
import RenameResourceDialog from "@/components/dialogs/resources/RenameResourceDialog.vue";
import { resourceTabInfo } from "@/components/dialogs/resources/resource-tabs";
import TablesTab from "@/components/dialogs/resources/TablesTab.vue";
import VariablesTab from "@/components/dialogs/resources/VariablesTab.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { RESOURCE_TABS, type ResourceTab } from "@/model/resources";
import { useColorStore } from "@/stores/color-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useFunctionStore } from "@/stores/function-store";
import { useIconStore } from "@/stores/icon-store";
import { useResourceRenameStore } from "@/stores/resource-rename-store";
import { useStyleStore } from "@/stores/style-store";
import { useTableStore } from "@/stores/table-store";

const { t } = useI18n();
const dialogs = useDialogStore();
const colors = useColorStore();
const icons = useIconStore();
const functions = useFunctionStore();
const renames = useResourceRenameStore();
const tables = useTableStore();
const styles = useStyleStore();

const open = useDialogOpen("resources");
const tab = ref<ResourceTab>("variables");
const query = ref("");
const highlight = ref<readonly string[]>();

const tabs = computed<ChoiceOption<ResourceTab>[]>(() =>
  RESOURCE_TABS.map((value) => ({ value, label: t(`resourcesDialog.tabs.${value}`), icon: resourceTabInfo[value].icon })),
);

watch(
  () => dialogs.current,
  (request) => {
    if (request?.kind !== "resources") {
      highlight.value = undefined;
      colors.cancel();
      icons.cancel();
      tables.cancel();
      styles.cancel();
      functions.cancel();
      renames.cancel();
      return;
    }
    if (request.tab !== undefined) {
      tab.value = request.tab;
    }
    if (request.highlight !== undefined) {
      query.value = "";
      highlight.value = request.highlight;
    }
  },
);
</script>

<template>
  <AppDialog
    v-model:open="open"
    v-model:search="query"
    v-model:tab="tab"
    :title="t('resourcesDialog.title')"
    size="lg"
    :search-label="t('resourcesDialog.search')"
    :tabs="tabs"
    :tabs-label="t('resourcesDialog.tabList')"
  >
    <VariablesTab v-if="tab === 'variables'" :query="query" :highlight="highlight" />
    <FunctionsTab v-else-if="tab === 'functions'" :query="query" :highlight="highlight" />
    <IconsTab v-else-if="tab === 'icons'" :query="query" :highlight="highlight" />
    <ImagesTab v-else-if="tab === 'images'" :query="query" :highlight="highlight" />
    <ColorsTab v-else-if="tab === 'colors'" :query="query" :highlight="highlight" />
    <StylesTab v-else-if="tab === 'styles'" :query="query" :highlight="highlight" />
    <TablesTab v-else-if="tab === 'tables'" :query="query" :highlight="highlight" />
    <GroupsTab v-else :query="query" :highlight="highlight" />
    <RenameResourceDialog />

    <template #footer>
      <AppButton variant="primary" @click="dialogs.close">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>
