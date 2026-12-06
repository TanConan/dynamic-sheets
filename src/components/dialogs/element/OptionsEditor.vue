<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import OptionRow from "@/components/dialogs/element/OptionRow.vue";
import AppButton from "@/components/ui/AppButton.vue";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { ChoiceElement } from "@/model/elements";
import { useConfigurationStore } from "@/stores/configuration-store";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  element: ChoiceElement;
}>();

const { t } = useI18n();
const configuration = useConfigurationStore();
const { errors, message } = useFieldErrors(() => props.element.id);

function add() {
  configuration.addOption(props.element.id, t("elementDialog.newOption", { number: props.element.options.length + 1 }));
}
</script>

<template>
  <div class="options-editor">
    <p v-if="element.options.length === 0" class="options-editor__empty">{{ t("elementDialog.noOptions") }}</p>
    <ol v-else class="options-editor__list">
      <OptionRow
        v-for="(option, index) in element.options"
        :key="option.id"
        :element="element"
        :option="option"
        :index="index"
        :label-error="message(errors.optionLabels[index])"
      />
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

.options-editor__add {
  align-self: flex-start;
}
</style>
