<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import EnabledWhenField from "@/components/dialogs/element/EnabledWhenField.vue";
import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import { argumentField, type ButtonElement } from "@/model/elements";
import { functionSignature } from "@/model/sheet-functions";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ButtonElement;
}>();

const NO_FUNCTION = "";
const NO_VARIABLE = "";

const { t } = useI18n();
const configuration = useConfigurationStore();
const script = useScriptStore();
const sheetStore = useSheetStore();
const { errors, message } = useFieldErrors(() => props.element.id);

const label = useElementProperty(() => props.element, "label");
const confirmation = useElementProperty(() => props.element, "confirmation");

const chosenFunction = computed(() => sheetStore.findFunction(props.element.function));

const functionName = computed({
  get: () => props.element.function,
  set: (name: string) => configuration.setFunction(props.element.id, name),
});

const functionOptions = computed((): ChoiceOption<string>[] => {
  const current = props.element.function;
  const missing = current !== NO_FUNCTION && chosenFunction.value === undefined;
  return [
    ...(current === NO_FUNCTION ? [{ value: NO_FUNCTION, label: t("elementDialog.noFunction") }] : []),
    ...(missing ? [{ value: current, label: current }] : []),
    ...sheetStore.functions.map((sheetFunction) => ({ value: sheetFunction.name, label: functionSignature(sheetFunction) })),
  ];
});

const functionHint = computed(() => {
  const description = chosenFunction.value?.description ?? "";
  return description === "" ? undefined : description;
});

function argumentOf(parameter: string) {
  return props.element.arguments[parameter] ?? "";
}

function setArgument(parameter: string, source: string) {
  configuration.setArgument(props.element.id, parameter, source);
}

function variableOptions(parameter: string): ChoiceOption<string>[] {
  const current = argumentOf(parameter).trim();
  const listed = current !== NO_VARIABLE && !script.assignableNames.includes(current);
  return [
    ...(current === NO_VARIABLE ? [{ value: NO_VARIABLE, label: t("elementDialog.chooseVariable") }] : []),
    ...(listed ? [{ value: current, label: current }] : []),
    ...script.assignableNames.map((name) => ({ value: name, label: name })),
  ];
}
</script>

<template>
  <ScriptField
    v-model="label"
    :label="t('elementDialog.buttonLabel')"
    :hint="t('elementDialog.buttonLabelHint', { example: '${heal_amount}' })"
    :error="message(errors.content)"
    data-field="label"
    mode="template"
    type="string"
  />
  <SelectField
    v-model="functionName"
    :label="t('elementDialog.function')"
    :hint="functionHint"
    :error="message(errors.function)"
    :options="functionOptions"
    data-field="function"
  />
  <template v-for="param in chosenFunction?.params ?? []" :key="param.name">
    <SelectField
      v-if="param.ref"
      :model-value="argumentOf(param.name).trim()"
      :label="t('elementDialog.argument', { name: param.name })"
      :hint="t('elementDialog.refArgumentHint')"
      :error="message(errors.arguments[param.name])"
      :options="variableOptions(param.name)"
      :data-field="argumentField(param.name)"
      @update:model-value="setArgument(param.name, $event)"
    />
    <ScriptField
      v-else
      :model-value="argumentOf(param.name)"
      :label="t('elementDialog.argument', { name: param.name })"
      :error="message(errors.arguments[param.name])"
      :data-field="argumentField(param.name)"
      mode="expression"
      @update:model-value="setArgument(param.name, $event)"
    />
  </template>
  <EnabledWhenField :element="element" />
  <ScriptField
    v-model="confirmation"
    :label="t('elementDialog.confirmation')"
    :hint="t('elementDialog.confirmationHint')"
    :error="message(errors.confirmation)"
    data-field="confirmation"
    mode="template"
    type="string"
  />
</template>
