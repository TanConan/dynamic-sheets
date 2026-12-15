<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { columnTypeIcons } from "@/components/dialogs/resources/column-types";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import SelectField from "@/components/ui/SelectField.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import { COLUMN_TYPES, type ColumnType } from "@/script";
import { useTableStore } from "@/stores/table-store";

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const tables = useTableStore();

const open = useOpenModel(
  () => tables.editedColumn !== undefined,
  () => tables.closeColumn(),
);

const confirmingType = useOpenModel(
  () => tables.pendingColumnType !== null,
  () => tables.cancelColumnType(),
);

const key = computed({
  get: () => tables.editedColumn?.key ?? "",
  set: (value: string) => tables.setColumnKey(value),
});

const label = computed({
  get: () => tables.editedColumn?.label ?? "",
  set: (value: string) => tables.setColumnLabel(value),
});

const type = computed({
  get: () => tables.editedColumn?.type ?? "text",
  set: (value: ColumnType) => tables.requestColumnType(value),
});

const typeOptions = computed<ChoiceOption<ColumnType>[]>(() =>
  COLUMN_TYPES.map((value) => ({ value, label: t(`editColumnDialog.types.${value}`), icon: columnTypeIcons[value] })),
);

const keyError = computed(() => {
  const column = tables.editedColumn;
  return column === undefined ? undefined : keyProblemMessage(tables.keyProblemOf(column), "column", column.key);
});

const misfits = computed(() => {
  const column = tables.editedColumn;
  const pending = tables.pendingColumnType;
  return column === undefined || pending === null ? 0 : tables.misfitsOf(column, pending);
});

const pendingTypeName = computed(() => (tables.pendingColumnType === null ? "" : t(`editColumnDialog.types.${tables.pendingColumnType}`)));
</script>

<template>
  <AppDialog v-model:open="open" :title="t('editColumnDialog.title')" size="sm">
    <form class="edit-column" @submit.prevent="tables.closeColumn">
      <TextField v-model="key" autofocus :label="t('editColumnDialog.key')" :hint="t('editColumnDialog.keyHint')" :error="keyError" code />
      <TextField v-model="label" :label="t('editColumnDialog.label')" :hint="t('editColumnDialog.labelHint')" />
      <SelectField v-model="type" :label="t('editColumnDialog.type')" :options="typeOptions" />
      <button type="submit" hidden />
    </form>
    <template #footer>
      <AppButton variant="primary" @click="tables.closeColumn">{{ t("common.done") }}</AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingType"
      :title="t('editColumnDialog.changeTypeTitle', { type: pendingTypeName })"
      :message="t('editColumnDialog.changeTypeMessage', { type: pendingTypeName, count: misfits }, misfits)"
      :confirm-label="t('editColumnDialog.changeType')"
      :cancel-label="t('common.cancel')"
      @confirm="tables.confirmColumnType"
    />
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-column {
  @include flex(column, flex-start, stretch, var(--space-md));
}
</style>
