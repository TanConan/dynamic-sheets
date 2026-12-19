<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { useSheetTitle } from "@/composables/use-sheet-title";
import { usePersistenceStore } from "@/stores/persistence-store";
import { useSheetStore } from "@/stores/sheet-store";

const { t } = useI18n();
const persistence = usePersistenceStore();
const sheetStore = useSheetStore();
const open = useDialogOpen("file-conflict");
const sheetTitle = useSheetTitle();

const name = computed(() => sheetTitle(sheetStore.sheet.name));
const kind = computed(() => (persistence.location?.kind === "drive" ? "drive" : "disk"));
</script>

<template>
  <AppDialog v-model:open="open" :title="t(`fileConflictDialog.${kind}.title`)" size="sm">
    <p class="file-conflict-dialog__message">{{ t(`fileConflictDialog.${kind}.message`, { name }) }}</p>
    <template #footer>
      <AppButton class="file-conflict-dialog__cancel" @click="persistence.answer(undefined)">{{ t("common.cancel") }}</AppButton>
      <AppButton @click="persistence.answer('copy')">{{ t("fileConflictDialog.copy") }}</AppButton>
      <AppButton variant="danger" @click="persistence.answer('load')">{{ t(`fileConflictDialog.${kind}.load`) }}</AppButton>
      <AppButton variant="primary" @click="persistence.answer('overwrite')">{{ t("fileConflictDialog.overwrite") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.file-conflict-dialog__message {
  font-size: var(--font-size-sm);
}

.file-conflict-dialog__cancel {
  margin-inline-end: auto;
}
</style>
