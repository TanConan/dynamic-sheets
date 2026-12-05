<script lang="ts" setup>
import { computed, nextTick, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { useVariableRenameStore } from "@/stores/variable-rename-store";

const { t } = useI18n();
const renames = useVariableRenameStore();
const errorMessage = useScriptErrorMessage();
const formId = useId();
const field = useTemplateRef("field");

const open = computed({
  get: () => renames.renaming !== null,
  set: (value: boolean) => {
    if (!value) {
      renames.cancel();
    }
  },
});

const error = computed(() => {
  const problem = renames.problem;
  if (problem === undefined) {
    return undefined;
  }
  if (problem === "required") {
    return t("renameVariableDialog.required");
  }
  return problem === "taken" ? t("renameVariableDialog.taken", { name: renames.name }) : errorMessage(problem);
});

watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick();
    field.value?.control?.focus();
    field.value?.control?.select();
  }
});
</script>

<template>
  <AppDialog v-model:open="open" :title="t('renameVariableDialog.title')" size="sm">
    <form :id="formId" @submit.prevent="renames.confirm">
      <TextField
        ref="field"
        v-model="renames.name"
        :label="t('renameVariableDialog.name')"
        :hint="t('renameVariableDialog.hint', { name: renames.renaming ?? '' })"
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
