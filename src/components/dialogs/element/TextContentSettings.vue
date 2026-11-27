<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import SelectField from "@/components/ui/SelectField.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import { isNamedElement, type ElementOfType } from "@/model/elements";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: ElementOfType<"text" | "label">;
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();

const content = useElementProperty(() => props.element, "content");

const labelTarget = computed({
  get: () => (props.element.type === "label" ? (props.element.for ?? "") : ""),
  set: (target: string) => sheetStore.updateElement(props.element.id, { for: target === "" ? null : target }),
});

const targetOptions = computed<ChoiceOption<string>[]>(() => [
  { value: "", label: t("elementDialog.noTarget") },
  ...sheetStore.elements.filter(isNamedElement).map((element) => ({
    value: element.id,
    label: element.name === "" ? t(`elements.types.${element.type}`) : element.name,
  })),
]);
</script>

<template>
  <TextField v-model="content" :label="t('elementDialog.text')" :hint="t('elementDialog.textHint', { example: '${price * 2}' })" multiline code />
  <SelectField v-if="element.type === 'label'" v-model="labelTarget" :label="t('elementDialog.labelFor')" :options="targetOptions" />
</template>
