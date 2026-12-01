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
const open = useDialogOpen("leave-sheet");

const isDraft = computed(() => persistence.location === null);
const sheetTitle = useSheetTitle();
const name = computed(() => sheetTitle(sheetStore.sheet.name));
</script>

<template>
  <AppDialog v-model:open="open" :title="isDraft ? t('leaveSheetDialog.draftTitle') : t('leaveSheetDialog.failedTitle')" size="sm">
    <p class="leave-sheet-dialog__message">
      {{ isDraft ? t("leaveSheetDialog.draftMessage", { name }) : t("leaveSheetDialog.failedMessage", { name }) }}
    </p>
    <template #footer>
      <AppButton class="leave-sheet-dialog__cancel" @click="persistence.answer(undefined)">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="danger" @click="persistence.answer('discard')">{{ t("leaveSheetDialog.discard") }}</AppButton>
      <AppButton variant="primary" @click="persistence.answer('save')">
        {{ isDraft ? t("leaveSheetDialog.saveAs") : t("leaveSheetDialog.save") }}
      </AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.leave-sheet-dialog__message {
  font-size: var(--font-size-sm);
}

.leave-sheet-dialog__cancel {
  margin-inline-end: auto;
}
</style>
