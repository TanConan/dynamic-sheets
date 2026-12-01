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
const sheetTitle = useSheetTitle();

const reason = computed(() => {
  if (persistence.location === null) {
    return "draft";
  }
  return persistence.status === "error" ? "failed" : "unsaved";
});
const name = computed(() => sheetTitle(sheetStore.sheet.name));
</script>

<template>
  <AppDialog v-model:open="open" :title="t(`leaveSheetDialog.${reason}.title`)" size="sm">
    <p class="leave-sheet-dialog__message">{{ t(`leaveSheetDialog.${reason}.message`, { name }) }}</p>
    <template #footer>
      <AppButton class="leave-sheet-dialog__cancel" @click="persistence.answer(undefined)">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="danger" @click="persistence.answer('discard')">{{ t("leaveSheetDialog.discard") }}</AppButton>
      <AppButton variant="primary" @click="persistence.answer('save')">
        {{ reason === "draft" ? t("leaveSheetDialog.saveAs") : t("leaveSheetDialog.save") }}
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
