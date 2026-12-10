<script lang="ts" setup>
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import { useOpenModel } from "@/composables/use-open-model";
import { useTableStore } from "@/stores/table-store";
import IconFileUp from "~icons/lucide/file-up";

const { t } = useI18n();
const tables = useTableStore();
const text = ref("");

const open = useOpenModel(
  () => tables.isImporting,
  () => tables.cancelImport(),
);

watch(
  () => tables.isImporting,
  (importing) => {
    if (importing) {
      text.value = "";
    }
  },
);
</script>

<template>
  <AppDialog v-model:open="open" :title="t('importCsvDialog.title')">
    <div class="import-csv">
      <p class="import-csv__intro">{{ t("importCsvDialog.intro") }}</p>
      <AppButton class="import-csv__file" :icon="IconFileUp" @click="tables.importFile">{{ t("importCsvDialog.chooseFile") }}</AppButton>
      <TextField v-model="text" :label="t('importCsvDialog.paste')" :hint="t('importCsvDialog.pasteHint')" multiline code />
    </div>
    <template #footer>
      <AppButton @click="tables.cancelImport">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" :disabled="text.trim() === ''" @click="tables.importText(text)">{{ t("importCsvDialog.import") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
// Replaces the grid of the edited table: from a file or from pasted text.
.import-csv {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.import-csv__intro {
  font-size: var(--font-size-sm);
}

.import-csv__file {
  align-self: flex-start;
}
</style>
