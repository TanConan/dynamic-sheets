<script lang="ts" setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import { useOpenModel } from "@/composables/use-open-model";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { useGroupStore, type EditGroupHost } from "@/stores/group-store";
import IconTrash from "~icons/lucide/trash";

const props = defineProps<{
  host: EditGroupHost;
}>();

const VISIBLE_WHEN_EXAMPLE = 'tab == "spells"';

const { t } = useI18n();
const groups = useGroupStore();
const errorMessage = useScriptErrorMessage();
const formId = useId();
const elementsId = useId();

const open = useOpenModel(
  () => groups.host === props.host,
  () => groups.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => groups.host === props.host && groups.confirmingRemoval,
  () => groups.cancelRemove(),
);

const title = computed(() => {
  if (groups.isNaming) {
    return t("editGroupDialog.nameTitle");
  }
  return groups.isAdding ? t("editGroupDialog.addTitle") : t("editGroupDialog.title");
});

const keyError = computed(() => {
  const problem = groups.problem;
  return problem === undefined ? undefined : t(`editGroupDialog.${problem}`, { key: groups.key });
});

const conditionError = computed(() => (groups.conditionErrors.length === 0 ? undefined : groups.conditionErrors.map(errorMessage).join(" · ")));
</script>

<template>
  <AppDialog v-model:open="open" :title="title" size="sm">
    <form :id="formId" class="edit-group" @submit.prevent="groups.save">
      <TextField autofocus v-model="groups.key" :label="t('editGroupDialog.key')" :error="keyError" code />
      <ScriptField
        v-model="groups.visibleWhen"
        :label="t('editGroupDialog.visibleWhen')"
        :hint="t('editGroupDialog.visibleWhenHint', { example: VISIBLE_WHEN_EXAMPLE })"
        :error="conditionError"
        data-field="visibleWhen"
        mode="expression"
        type="boolean"
      />
      <section v-if="!groups.isAdding" class="edit-group__elements" :aria-labelledby="elementsId">
        <h3 :id="elementsId" class="edit-group__heading">{{ t("editGroupDialog.elements") }}</h3>
        <UsesTree v-if="groups.editedUses.length > 0" :uses="groups.editedUses" />
        <p v-else class="edit-group__empty">{{ t("editGroupDialog.noElements") }}</p>
      </section>
    </form>
    <template #footer>
      <AppButton v-if="!groups.isAdding" class="edit-group__remove" variant="danger" :icon="IconTrash" @click="groups.remove">
        {{ t("editGroupDialog.remove") }}
      </AppButton>
      <AppButton @click="groups.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="groups.problem !== undefined">
        {{ groups.isAdding ? t("editGroupDialog.add") : t("editGroupDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editGroupDialog.removeUsedTitle')"
      :message="t('editGroupDialog.removeUsedMessage', { key: groups.editedKey ?? '' }, groups.editedUses.length)"
      :confirm-label="t('editGroupDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="groups.confirmRemove"
    >
      <UsesTree :uses="groups.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-group {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.edit-group__elements {
  @include flex(column, flex-start, stretch, var(--space-2xs));
}

.edit-group__heading {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.edit-group__empty {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

// Remove sits at the start, away from Cancel and Save.
.edit-group__remove {
  margin-inline-end: auto;
}
</style>
