<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import { useOpenModel } from "@/composables/use-open-model";
import { useDialogStore } from "@/stores/dialog-store";

const { t } = useI18n();
const dialogs = useDialogStore();

const open = useOpenModel(
  () => dialogs.confirmingDiscard,
  () => dialogs.keepEditing(),
);
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="t('discardDialog.title')"
    :message="t('discardDialog.message')"
    :confirm-label="t('discardDialog.discard')"
    :cancel-label="t('discardDialog.keepEditing')"
    @confirm="dialogs.discardChanges"
    @cancel="dialogs.keepEditing"
  />
</template>
