<script lang="ts" setup>
import { computed, nextTick, useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditColumnDialog from "@/components/dialogs/resources/EditColumnDialog.vue";
import ImportCsvDialog from "@/components/dialogs/resources/ImportCsvDialog.vue";
import TableGrid from "@/components/dialogs/resources/TableGrid.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useHighlight } from "@/composables/use-highlight";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import { focusOpensKeyboard } from "@/composables/use-tap";
import type { TableMatching } from "@/script";
import { useTableStore } from "@/stores/table-store";
import IconEqual from "~icons/lucide/equal";
import IconFileSpreadsheet from "~icons/lucide/file-spreadsheet";
import IconPlus from "~icons/lucide/plus";
import IconStairs from "~icons/lucide/chart-no-axes-column-increasing";
import IconTrash from "~icons/lucide/trash";

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const tables = useTableStore();
const formId = useId();
const content = useTemplateRef("content");
const grid = useTemplateRef("grid");

const open = useOpenModel(
  () => tables.isEditing,
  () => tables.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => tables.confirmingRemoval,
  () => tables.cancelRemove(),
);

const confirmingColumnRemoval = useOpenModel(
  () => tables.confirmingColumnRemoval,
  () => tables.cancelColumnRemoval(),
);

const key = computed({
  get: () => tables.draft.key,
  set: (value: string) => tables.setKey(value),
});

const matching = computed({
  get: () => tables.draft.matching,
  set: (value: TableMatching) => tables.setMatching(value),
});

const matchingOptions = computed<ChoiceOption<TableMatching>[]>(() => [
  { value: "exact", label: t("tablesTab.matchings.exact"), icon: IconEqual },
  { value: "threshold", label: t("tablesTab.matchings.threshold"), icon: IconStairs },
]);

const keyError = computed(() => keyProblemMessage(tables.keyProblem, "table", tables.draft.key));

const removedColumnCount = computed(() => tables.removedColumnUses.length);

async function addRow() {
  tables.addRow();
  if (focusOpensKeyboard()) {
    return;
  }
  await nextTick();
  grid.value?.focusCell(tables.draft.rows.length - 1, 0);
}

useHighlight(content, () => tables.highlight);
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="tables.isAdding ? t('editTableDialog.addTitle') : t('editTableDialog.title')"
    size="lg"
    resizable
    height-key="edit-table"
  >
    <div ref="content" class="edit-table">
      <form :id="formId" class="edit-table__settings" @submit.prevent="tables.save">
        <TextField v-model="key" autofocus class="edit-table__key" :label="t('editTableDialog.key')" :error="keyError" code />
        <ChoiceField v-model="matching" :label="t('editTableDialog.matching')" :options="matchingOptions" />
      </form>
      <p class="edit-table__hint">{{ t(`editTableDialog.matchingHints.${tables.draft.matching}`) }}</p>
      <TableGrid ref="grid" class="edit-table__grid" />
      <div class="edit-table__actions">
        <AppButton :icon="IconPlus" @click="addRow">{{ t("editTableDialog.addRow") }}</AppButton>
        <AppButton :icon="IconFileSpreadsheet" @click="tables.startImport">{{ t("editTableDialog.importCsv") }}</AppButton>
      </div>
      <p class="edit-table__hint">{{ t("editTableDialog.gridHint") }}</p>
    </div>
    <template #footer>
      <AppButton v-if="!tables.isAdding" class="edit-table__remove" variant="danger" :icon="IconTrash" @click="tables.remove">
        {{ t("editTableDialog.remove") }}
      </AppButton>
      <span v-if="!tables.canSave" class="edit-table__problems">{{ t("editTableDialog.fixProblems") }}</span>
      <AppButton @click="tables.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!tables.canSave">
        {{ tables.isAdding ? t("editTableDialog.add") : t("editTableDialog.save") }}
      </AppButton>
    </template>
    <EditColumnDialog />
    <ImportCsvDialog />
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editTableDialog.removeUsedTitle')"
      :message="t('editTableDialog.removeUsedMessage', { key: tables.editedKey ?? '' }, tables.editedUses.length)"
      :confirm-label="t('editTableDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="tables.confirmRemove"
    >
      <UsesTree :uses="tables.editedUses" />
    </ConfirmDialog>
    <ConfirmDialog
      v-model:open="confirmingColumnRemoval"
      :title="t('editTableDialog.removeColumnsTitle', removedColumnCount)"
      :message="t('editTableDialog.removeColumnsMessage', removedColumnCount)"
      :confirm-label="t('editTableDialog.saveAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="tables.confirmColumnRemoval"
    >
      <section v-for="{ column, uses } in tables.removedColumnUses" :key="column" class="edit-table__removed">
        <h3 class="edit-table__removed-title">{{ column }}</h3>
        <UsesTree :uses="uses" />
      </section>
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
// The key and matching of a table, its grid with Add row and Import CSV below. The grid is always as high as the
// table and only scrolls sideways; the dialog scrolls when the table is taller.
.edit-table {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.edit-table__settings {
  @include flex(column, flex-start, stretch, var(--space-md));

  @include respond-to(sm) {
    flex-direction: row;
    align-items: flex-start;
  }
}

.edit-table__key {
  flex: 1 1 auto;
}

.edit-table__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.edit-table__actions {
  @include flex(row, flex-start, center, var(--space-sm));
  flex-wrap: wrap;
}

// Remove sits at the start, away from Cancel and Save.
.edit-table__remove {
  margin-inline-end: auto;
}

.edit-table__problems {
  color: var(--color-danger);
  font-size: var(--font-size-xs);
}

.edit-table__removed {
  @include flex(column, flex-start, stretch, var(--space-2xs));
}

.edit-table__removed-title {
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}
</style>
