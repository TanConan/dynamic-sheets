<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import { useDialogStore } from "@/stores/dialog-store";

const { t } = useI18n();
const dialogs = useDialogStore();

const open = computed({
  get: () => dialogs.confirmingDiscard,
  set: (value: boolean) => {
    if (!value) {
      dialogs.keepEditing();
    }
  },
});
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
