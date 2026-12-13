<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import RichText from "@/components/sheet/RichText.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { richMessageText } from "@/i18n/rich-message";
import { useButtonStore } from "@/stores/button-store";
import { useDialogStore } from "@/stores/dialog-store";

const { t } = useI18n();
const dialogs = useDialogStore();
const buttons = useButtonStore();
const open = useDialogOpen("button-confirmation");

const elementId = computed(() => (dialogs.current?.kind === "button-confirmation" ? dialogs.current.elementId : undefined));
const question = computed(() => (elementId.value === undefined ? [] : buttons.confirmationOf(elementId.value)));
const label = computed(() => (elementId.value === undefined ? [] : buttons.labelOf(elementId.value)));

function confirm() {
  if (elementId.value !== undefined) {
    buttons.confirm(elementId.value);
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="richMessageText(label)" size="sm">
    <template #title>
      <RichText :text="label" />
    </template>
    <p class="button-confirmation__question">
      <RichText :text="question" />
    </p>
    <template #footer>
      <AppButton @click="dialogs.requestClose">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" @click="confirm">{{ t("common.confirm") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.button-confirmation__question {
  font-size: var(--font-size-sm);
  white-space: pre-wrap;
}
</style>
