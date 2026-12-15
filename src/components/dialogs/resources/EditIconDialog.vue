<script lang="ts" setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";

import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import TextField from "@/components/ui/TextField.vue";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import { useIconStore } from "@/stores/icon-store";
import IconFileUp from "~icons/lucide/file-up";
import IconTrash from "~icons/lucide/trash";

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const icons = useIconStore();
const formId = useId();

const open = useOpenModel(
  () => icons.isEditing,
  () => icons.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => icons.confirmingRemoval,
  () => icons.cancelRemove(),
);

const error = computed(() => keyProblemMessage(icons.keyProblem, "icon", icons.key));
</script>

<template>
  <AppDialog v-model:open="open" :title="icons.isAdding ? t('editIconDialog.addTitle') : t('editIconDialog.title')" size="sm">
    <form :id="formId" class="edit-icon" @submit.prevent="icons.save">
      <TextField v-model="icons.key" autofocus :label="t('editIconDialog.key')" :error="error" code />
      <div class="edit-icon__preview">
        <span class="edit-icon__frame">
          <MaskedIcon class="edit-icon__image" :image="icons.image" :label="icons.key" />
        </span>
        <p class="edit-icon__hint">{{ t("editIconDialog.hint") }}</p>
        <AppButton class="edit-icon__replace" :icon="IconFileUp" @click="icons.pickReplacement()">{{ t("editIconDialog.replace") }}</AppButton>
      </div>
    </form>
    <template #footer>
      <AppButton v-if="!icons.isAdding" class="edit-icon__remove" variant="danger" :icon="IconTrash" @click="icons.remove">
        {{ t("editIconDialog.remove") }}
      </AppButton>
      <AppButton @click="icons.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!icons.canSave">
        {{ icons.isAdding ? t("editIconDialog.add") : t("editIconDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editIconDialog.removeUsedTitle')"
      :message="t('editIconDialog.removeUsedMessage', { key: icons.editedKey ?? '' }, icons.editedUses.length)"
      :confirm-label="t('editIconDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="icons.confirmRemove"
    >
      <UsesTree :uses="icons.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-icon {
  @include flex(column, flex-start, stretch, var(--space-md));
}

// The icon as it appears on the sheet (a silhouette in the text color), large, with the file it comes from.
.edit-icon__preview {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: var(--space-xs) var(--space-md);
}

.edit-icon__frame {
  display: flex;
  grid-row: span 2;
  padding: var(--space-sm);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.edit-icon__image {
  font-size: 3rem;
}

.edit-icon__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.edit-icon__replace {
  justify-self: start;
}

// Remove sits at the start, away from Cancel and Save.
.edit-icon__remove {
  margin-inline-end: auto;
}
</style>
