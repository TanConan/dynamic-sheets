<script lang="ts" setup>
import { computed, useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import FunctionBodyField from "@/components/dialogs/resources/FunctionBodyField.vue";
import FunctionParameterRow from "@/components/dialogs/resources/FunctionParameterRow.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import { useOpenModel } from "@/composables/use-open-model";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { functionSignature } from "@/model/sheet-functions";
import { lineNumberAt, type ScriptError } from "@/script";
import { useFunctionStore } from "@/stores/function-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconPlus from "~icons/lucide/plus";
import IconTrash from "~icons/lucide/trash";

const { t } = useI18n();
const functions = useFunctionStore();
const sheetStore = useSheetStore();
const errorMessage = useScriptErrorMessage();
const formId = useId();
const bodyField = useTemplateRef("bodyField");

const open = useOpenModel(
  () => functions.isEditing,
  () => functions.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => functions.confirmingRemoval,
  () => functions.cancelRemove(),
);

const nameError = computed(() =>
  functions.nameProblem === undefined ? undefined : t(`editFunctionDialog.nameProblems.${functions.nameProblem}`, { name: functions.name }),
);

const signature = computed(() => `function ${functionSignature({ name: functions.name, params: functions.params })} {`);

function bodyContext() {
  return {
    parameters: functions.params.map((param) => param.name),
    functions: sheetStore.functions
      .filter((sheetFunction) => sheetFunction.name !== functions.editedName)
      .map((sheetFunction) => ({ name: sheetFunction.name, detail: functionSignature(sheetFunction) })),
  };
}

function problemLabel(error: ScriptError) {
  const message = errorMessage(error);
  return error.span === undefined ? message : t("editFunctionDialog.problemAtLine", { line: lineNumberAt(functions.body, error.span.start), message });
}

function showProblem(error: ScriptError) {
  if (error.span !== undefined) {
    bodyField.value?.select(error.span);
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="functions.isAdding ? t('editFunctionDialog.addTitle') : t('editFunctionDialog.title')"
    size="lg"
    resizable
    height-key="edit-function"
  >
    <form :id="formId" class="edit-function" @submit.prevent="functions.save">
      <div class="edit-function__head">
        <TextField v-model="functions.name" :autofocus="functions.caretRequest === null" :label="t('editFunctionDialog.name')" :error="nameError" code />
        <TextField v-model="functions.description" :label="t('editFunctionDialog.description')" :hint="t('editFunctionDialog.descriptionHint')" />
      </div>
      <fieldset class="edit-function__parameters">
        <legend class="edit-function__legend">{{ t("editFunctionDialog.parameters") }}</legend>
        <p v-if="functions.params.length === 0" class="edit-function__hint">{{ t("editFunctionDialog.noParameters") }}</p>
        <ol v-else class="edit-function__parameter-list">
          <FunctionParameterRow
            v-for="(param, index) in functions.params"
            :key="param.id"
            :param="param"
            :index="index"
            :count="functions.params.length"
            :problem="functions.parameterProblems.get(param.id)"
          />
        </ol>
        <AppButton class="edit-function__add" :icon="IconPlus" @click="functions.addParameter">{{ t("editFunctionDialog.addParameter") }}</AppButton>
      </fieldset>
      <FunctionBodyField
        ref="bodyField"
        v-model="functions.body"
        :label="t('editFunctionDialog.body')"
        :hint="t('editFunctionDialog.bodyHint')"
        :signature="signature"
        :errors="functions.errors"
        :body="bodyContext"
        :autofocus="functions.caretRequest !== null"
        :caret="functions.caretRequest?.caret"
      />
      <section v-if="functions.errors.length > 0" class="edit-function__problems">
        <h3 class="edit-function__legend">{{ t("editFunctionDialog.problems", functions.errors.length) }}</h3>
        <ul class="edit-function__problem-list">
          <li v-for="(error, index) in functions.errors" :key="index">
            <button v-if="error.span !== undefined" type="button" class="edit-function__problem" @click="showProblem(error)">
              {{ problemLabel(error) }}
            </button>
            <span v-else class="edit-function__problem">{{ problemLabel(error) }}</span>
          </li>
        </ul>
      </section>
    </form>
    <template #footer>
      <AppButton v-if="!functions.isAdding" class="edit-function__remove" variant="danger" :icon="IconTrash" @click="functions.remove">
        {{ t("editFunctionDialog.remove") }}
      </AppButton>
      <AppButton @click="functions.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!functions.canSave">
        {{ functions.isAdding ? t("editFunctionDialog.add") : t("editFunctionDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editFunctionDialog.removeUsedTitle')"
      :message="t('editFunctionDialog.removeUsedMessage', { name: functions.editedName ?? '' }, functions.editedUses.length)"
      :confirm-label="t('editFunctionDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="functions.confirmRemove"
    >
      <UsesTree :uses="functions.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-function {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.edit-function__head {
  display: grid;
  gap: var(--space-md);

  @include respond-to(sm) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    align-items: start;
  }
}

.edit-function__parameters {
  @include flex(column, flex-start, stretch, var(--space-xs));
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.edit-function__legend {
  padding: 0;
  margin-block-end: var(--space-2xs);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.edit-function__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.edit-function__parameter-list {
  @include flex(column, flex-start, stretch, var(--space-xs));
}

.edit-function__add {
  align-self: flex-start;
}

.edit-function__problems {
  @include flex(column, flex-start, stretch, var(--space-2xs));
}

.edit-function__problem-list {
  @include flex(column, flex-start, stretch, var(--space-2xs));
}

.edit-function__problem {
  color: var(--color-danger);
  font-size: var(--font-size-sm);
  text-align: start;
}

button.edit-function__problem {
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    @include focus-ring;
  }
}

.edit-function__remove {
  margin-inline-end: auto;
}
</style>
