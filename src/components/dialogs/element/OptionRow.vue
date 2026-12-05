<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import IconButton from "@/components/ui/IconButton.vue";
import TextField from "@/components/ui/TextField.vue";
import { useDraft } from "@/composables/use-draft";
import { optionKeyProblem, optionLabelField, type ChoiceElement, type Option } from "@/model/elements";
import { useDesignStore } from "@/stores/design-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconArrowDown from "~icons/lucide/arrow-down";
import IconArrowUp from "~icons/lucide/arrow-up";
import IconTrash from "~icons/lucide/trash";

const props = defineProps<{
  element: ChoiceElement;
  option: Option;
  index: number;
  labelError?: string;
}>();

const { t } = useI18n();
const design = useDesignStore();
const sheetStore = useSheetStore();

const { value: key, apply: applyKey } = useDraft(
  () => props.option.key,
  (next) => design.renameOptionKey(props.element.id, props.option.id, next),
);

const keyError = computed(() => {
  const problem = optionKeyProblem(props.element.options, props.option.id, key.value);
  if (problem === undefined) {
    return undefined;
  }
  return problem === "required" ? t("elementDialog.keyRequired") : t("elementDialog.duplicateKey");
});

const label = computed({
  get: () => props.option.label,
  set: (next: string) => sheetStore.setOptionLabel(props.element.id, props.option.id, next),
});
</script>

<template>
  <li class="option-row">
    <TextField v-model="key" class="option-row__key" :label="t('elementDialog.optionKey')" :error="keyError" code @commit="applyKey" />
    <ScriptField
      v-model="label"
      class="option-row__label"
      :data-field="optionLabelField(option.id)"
      :label="t('elementDialog.optionLabel')"
      :error="labelError"
      mode="template"
      type="string"
    />
    <div class="option-row__actions">
      <IconButton
        :icon="IconArrowUp"
        :label="t('common.moveUp')"
        size="sm"
        :disabled="index === 0"
        @click="sheetStore.moveOption(element.id, option.id, index - 1)"
      />
      <IconButton
        :icon="IconArrowDown"
        :label="t('common.moveDown')"
        size="sm"
        :disabled="index === element.options.length - 1"
        @click="sheetStore.moveOption(element.id, option.id, index + 1)"
      />
      <IconButton
        :icon="IconTrash"
        :label="t('elementDialog.removeOption')"
        size="sm"
        variant="danger"
        @click="sheetStore.removeOption(element.id, option.id)"
      />
    </div>
  </li>
</template>

<style lang="scss" scoped>
// The container is the options editor: wide enough, key, label and actions share one row.
.option-row {
  display: grid;
  grid-template-areas:
    "key actions"
    "label label";
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--space-xs);
  padding-bottom: var(--space-sm);
  border-bottom: 1px solid var(--color-border);
}

.option-row__key {
  grid-area: key;
}

.option-row__label {
  grid-area: label;
}

.option-row__actions {
  @include flex(row, flex-end, center);
  grid-area: actions;
  min-height: var(--control-height);
}

@container (width >= 30rem) {
  .option-row {
    grid-template-areas: "key label actions";
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
    align-items: start;
  }

  .option-row__actions {
    margin-top: calc(var(--font-size-sm) * var(--line-height-base) + var(--space-2xs));
  }
}
</style>
