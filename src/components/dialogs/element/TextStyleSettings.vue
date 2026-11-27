<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import CheckboxField from "@/components/ui/CheckboxField.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import type { SheetElement, TextStyle } from "@/model/elements";
import { useSheetStore } from "@/stores/sheet-store";
import IconAlignCenter from "~icons/lucide/align-center";
import IconAlignLeft from "~icons/lucide/align-left";
import IconAlignRight from "~icons/lucide/align-right";

const props = defineProps<{
  element: Extract<SheetElement, { style: TextStyle }>;
}>();

const MIN_FONT_SIZE = 4;
const MAX_FONT_SIZE = 96;

const { t } = useI18n();
const sheetStore = useSheetStore();

function styleProperty<Key extends keyof TextStyle>(key: Key) {
  return computed({
    get: () => props.element.style[key],
    set: (value: TextStyle[Key]) => sheetStore.updateElement(props.element.id, { style: { ...props.element.style, [key]: value } }),
  });
}

const fontSize = styleProperty("fontSize");
const textAlign = styleProperty("textAlign");
const fontWeight = styleProperty("fontWeight");

const bold = computed({
  get: () => fontWeight.value === "bold",
  set: (value: boolean) => (fontWeight.value = value ? "bold" : "regular"),
});

const fontSizeInRange = computed({
  get: () => fontSize.value,
  set: (value: number) => (fontSize.value = Math.min(Math.max(value, MIN_FONT_SIZE), MAX_FONT_SIZE)),
});

const alignOptions = computed<ChoiceOption<TextStyle["textAlign"]>[]>(() => [
  { value: "start", label: t("elementDialog.alignStart"), icon: IconAlignLeft },
  { value: "center", label: t("elementDialog.alignCenter"), icon: IconAlignCenter },
  { value: "end", label: t("elementDialog.alignEnd"), icon: IconAlignRight },
]);
</script>

<template>
  <NumberField v-model="fontSizeInRange" :label="t('elementDialog.fontSize')" unit="pt" :min="MIN_FONT_SIZE" :max="MAX_FONT_SIZE" :step="0.5" />
  <SelectField v-model="textAlign" :label="t('elementDialog.alignment')" :options="alignOptions" />
  <CheckboxField v-model="bold" :label="t('elementDialog.bold')" />
</template>
