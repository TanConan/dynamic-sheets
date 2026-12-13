<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import CheckboxField from "@/components/ui/CheckboxField.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import TextField from "@/components/ui/TextField.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { useFunctionStore, type ParameterDraft, type ParameterProblem } from "@/stores/function-store";
import IconX from "~icons/lucide/x";

const props = defineProps<{
  param: ParameterDraft;
  index: number;
  count: number;
  problem?: ParameterProblem;
}>();

const { t } = useI18n();
const functions = useFunctionStore();
const errorMessage = useScriptErrorMessage();

const name = computed({
  get: () => props.param.name,
  set: (value: string) => functions.setParameterName(props.param.id, value),
});

const isRef = computed({
  get: () => props.param.ref,
  set: (value: boolean) => functions.setParameterRef(props.param.id, value),
});

const error = computed(() => {
  const problem = props.problem;
  if (problem === undefined) {
    return undefined;
  }
  return typeof problem === "string" ? t(`editFunctionDialog.parameterProblems.${problem}`, { name: props.param.name }) : errorMessage(problem);
});

const label = computed(() => t("editFunctionDialog.parameterName", { index: props.index + 1 }));
</script>

<template>
  <li class="function-parameter" data-reorder-item>
    <TextField v-model="name" :label="label" :error="error" hide-label code />
    <span class="function-parameter__control">
      <CheckboxField v-model="isRef" :label="t('editFunctionDialog.ref')" variant="switch" />
    </span>
    <span class="function-parameter__control">
      <ReorderHandle :index="index" :count="count" :label="param.name" @move="functions.moveParameter(param.id, $event)" />
      <IconButton :icon="IconX" :label="t('editFunctionDialog.removeParameter', { name: param.name })" @click="functions.removeParameter(param.id)" />
    </span>
  </li>
</template>

<style lang="scss" scoped>
// One parameter: its name, whether it is a reference, and the actions to move and remove it.
// The switch and the actions are centered on the name field, also when an error below it makes the row taller.
.function-parameter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: start;
  gap: var(--space-sm);
}

.function-parameter__control {
  @include flex(row, flex-start, center, var(--space-2xs));
  min-height: var(--control-height);
}
</style>
