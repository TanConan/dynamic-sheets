<script lang="ts" setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import StyleFields from "@/components/dialogs/element/StyleFields.vue";
import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import TextField from "@/components/ui/TextField.vue";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import { useScriptErrorsMessage } from "@/composables/use-script-error-message";
import { ALL_STYLE_PROPERTIES, useStyleStore } from "@/stores/style-store";
import IconTrash from "~icons/lucide/trash";

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const errorsMessage = useScriptErrorsMessage();
const styles = useStyleStore();
const formId = useId();

const open = useOpenModel(
  () => styles.isEditing,
  () => styles.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => styles.confirmingRemoval,
  () => styles.cancelRemove(),
);

const keyError = computed(() => keyProblemMessage(styles.keyProblem, "style", styles.key));
const expressionError = computed(() => errorsMessage(styles.errors));
</script>

<template>
  <AppDialog v-model:open="open" :title="styles.isAdding ? t('editStyleDialog.addTitle') : t('editStyleDialog.title')">
    <form :id="formId" class="edit-style" @submit.prevent="styles.save">
      <FieldGroup>
        <div class="edit-style__key">
          <TextField
            v-model="styles.key"
            class="edit-style__key-field"
            :autofocus="styles.caretRequest === null"
            :label="t('editStyleDialog.key')"
            :error="keyError"
            code
          />
          <StylePreview class="edit-style__preview" :content="{ style: styles.style }" :title="styles.key" />
        </div>
      </FieldGroup>
      <StyleFields v-model:source="styles.style" :defaults="styles.defaults" :properties="ALL_STYLE_PROPERTIES" :own-key="styles.editedKey ?? undefined" />
      <FieldGroup>
        <ScriptField
          v-model="styles.style"
          :label="t('editStyleDialog.expression')"
          :hint="t('editStyleDialog.expressionHint', { example: '{borderWidth: 1, boxBackground: #color.paper}' })"
          :error="expressionError"
          :autofocus="styles.caretRequest !== null"
          :caret="styles.caretRequest?.caret"
          data-field="style"
          mode="expression"
          type="map"
          style-place="element"
        />
      </FieldGroup>
    </form>
    <template #footer>
      <AppButton v-if="!styles.isAdding" class="edit-style__remove" variant="danger" :icon="IconTrash" @click="styles.remove">
        {{ t("editStyleDialog.remove") }}
      </AppButton>
      <AppButton @click="styles.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!styles.canSave">
        {{ styles.isAdding ? t("editStyleDialog.add") : t("editStyleDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editStyleDialog.removeUsedTitle')"
      :message="t('editStyleDialog.removeUsedMessage', { key: styles.editedKey ?? '' }, styles.editedUses.length)"
      :confirm-label="t('editStyleDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="styles.confirmRemove"
    >
      <UsesTree :uses="styles.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-style {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

// The key with a sample of the style as it is being edited.
.edit-style__key {
  @include flex(row, flex-start, flex-end, var(--space-md));
}

.edit-style__key-field {
  flex: 1 1 auto;
  min-width: 0;
}

.edit-style__preview {
  margin-bottom: var(--space-xs);
}

// Remove sits at the start, away from Cancel and Save.
.edit-style__remove {
  margin-inline-end: auto;
}
</style>
