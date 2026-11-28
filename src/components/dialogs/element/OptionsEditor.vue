<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ElementOfType, Option } from "@/model/elements";
import { useFieldErrors } from "@/composables/use-field-errors";
import { uniqueName } from "@/model/names";
import { useSheetStore } from "@/stores/sheet-store";
import IconArrowDown from "~icons/lucide/arrow-down";
import IconArrowUp from "~icons/lucide/arrow-up";
import IconPlus from "~icons/lucide/plus";
import IconTrash from "~icons/lucide/trash";

const props = defineProps<{
  element: ElementOfType<"select" | "radio-group">;
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();

const options = computed(() => props.element.options);
const { errors, message } = useFieldErrors(() => props.element.id);

function update(next: Option[]) {
  sheetStore.updateElement(props.element.id, { options: next });
}

function change(index: number, patch: Partial<Option>) {
  update(options.value.map((option, candidate) => (candidate === index ? { ...option, ...patch } : option)));
}

function move(index: number, offset: number) {
  const next = [...options.value];
  const [option] = next.splice(index, 1);
  if (option !== undefined) {
    next.splice(index + offset, 0, option);
    update(next);
  }
}

function remove(index: number) {
  update(options.value.filter((_, candidate) => candidate !== index));
}

function add() {
  const key = uniqueName(
    "option",
    options.value.map((option) => option.key),
  );
  update([...options.value, { key, label: t("elementDialog.newOption", { number: options.value.length + 1 }) }]);
}

function keyError(index: number) {
  const key = options.value[index]?.key ?? "";
  if (key === "") {
    return t("elementDialog.keyRequired");
  }
  return options.value.some((option, candidate) => candidate !== index && option.key === key) ? t("elementDialog.duplicateKey") : undefined;
}
</script>

<template>
  <div class="options-editor">
    <p v-if="options.length === 0" class="options-editor__empty">{{ t("elementDialog.noOptions") }}</p>
    <ol v-else class="options-editor__list">
      <li v-for="(option, index) in options" :key="index" class="options-editor__option">
        <TextField
          class="options-editor__key"
          :model-value="option.key"
          :label="t('elementDialog.optionKey')"
          :error="keyError(index)"
          code
          @update:model-value="change(index, { key: $event })"
        />
        <ScriptField
          class="options-editor__label"
          :model-value="option.label"
          :label="t('elementDialog.optionLabel')"
          :error="message(errors.optionLabels[index])"
          mode="template"
          type="string"
          @update:model-value="change(index, { label: $event })"
        />
        <div class="options-editor__actions">
          <IconButton :icon="IconArrowUp" :label="t('elementDialog.moveUp')" size="sm" :disabled="index === 0" @click="move(index, -1)" />
          <IconButton :icon="IconArrowDown" :label="t('elementDialog.moveDown')" size="sm" :disabled="index === options.length - 1" @click="move(index, 1)" />
          <IconButton :icon="IconTrash" :label="t('elementDialog.removeOption')" size="sm" variant="danger" @click="remove(index)" />
        </div>
      </li>
    </ol>
    <AppButton class="options-editor__add" :icon="IconPlus" @click="add">{{ t("elementDialog.addOption") }}</AppButton>
  </div>
</template>

<style lang="scss" scoped>
.options-editor {
  @include flex(column, flex-start, stretch, var(--space-sm));
  container-type: inline-size;
}

.options-editor__empty {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.options-editor__list {
  @include flex(column, flex-start, stretch, var(--space-sm));
}

.options-editor__option {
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

.options-editor__key {
  grid-area: key;
}

.options-editor__label {
  grid-area: label;
}

.options-editor__actions {
  @include flex(row, flex-end, center);
  grid-area: actions;
  min-height: var(--control-height);
}

@container (width >= 30rem) {
  .options-editor__option {
    grid-template-areas: "key label actions";
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
    align-items: start;
  }

  .options-editor__actions {
    margin-top: calc(var(--font-size-sm) * var(--line-height-base) + var(--space-2xs));
  }
}

.options-editor__add {
  align-self: flex-start;
}
</style>
