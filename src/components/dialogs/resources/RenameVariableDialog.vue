<script lang="ts" setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import { useVariableNameMessage } from "@/composables/use-variable-name-message";
import { useOpenModel } from "@/composables/use-open-model";
import { useVariableRenameStore } from "@/stores/variable-rename-store";

const { t } = useI18n();
const renames = useVariableRenameStore();
const nameMessage = useVariableNameMessage();
const formId = useId();

const open = useOpenModel(
  () => renames.renaming !== null,
  () => renames.cancel(),
);

const error = computed(() => {
  const problem = renames.problem;
  return problem === undefined ? undefined : nameMessage(problem, renames.name);
});
</script>

<template>
  <AppDialog v-model:open="open" :title="t('renameVariableDialog.title')" size="sm">
    <form :id="formId" @submit.prevent="renames.confirm">
      <TextField
        autofocus
        v-model="renames.name"
        :label="t('renameVariableDialog.name')"
        :hint="t('renameVariableDialog.hint', { name: renames.lastRenamed })"
        :error="error"
        code
      />
    </form>
    <template #footer>
      <AppButton @click="renames.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="renames.problem !== undefined">
        {{ t("renameVariableDialog.rename") }}
      </AppButton>
    </template>
  </AppDialog>
</template>
