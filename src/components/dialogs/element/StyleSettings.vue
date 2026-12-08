<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { useStyleProperty } from "@/composables/use-style-property";
import { defaultBackgroundKey, defaultColorKey, elementStyleDefaults, type SheetElement } from "@/model/elements";
import { isReferenceValue, referenceValue, TEXT_ALIGNS, type FontStyle, type FontWeight, type ReferenceValue, type TextAlign, type Value } from "@/script";
import { useSheetStore } from "@/stores/sheet-store";
import IconAlignCenter from "~icons/lucide/align-center";
import IconAlignLeft from "~icons/lucide/align-left";
import IconAlignRight from "~icons/lucide/align-right";

const props = defineProps<{
  element: SheetElement;
}>();

const MIN_FONT_SIZE = 4;
const MAX_FONT_SIZE = 96;

const { t } = useI18n();
const sheetStore = useSheetStore();
const { renderedColorOf } = useRenderedColor();
const { errors, message } = useFieldErrors(() => props.element.id);

const style = useElementProperty(() => props.element, "style");
const defaults = computed(() => elementStyleDefaults(props.element.type));
const defaultColor = computed(() => colorReference(defaultColorKey(props.element.type)));
const defaultBackground = computed(() => colorReference(defaultBackgroundKey(props.element.type)));
const hasText = computed(() => props.element.type !== "checkbox");
const UNSET = "";

const fontSize = useStyleProperty(
  () => props.element,
  "fontSize",
  (value: Value): value is number => typeof value === "number" && value > 0,
  () => defaults.value.fontSize,
);
const textAlign = useStyleProperty(
  () => props.element,
  "textAlign",
  (value: Value): value is TextAlign => (TEXT_ALIGNS as readonly Value[]).includes(value),
  () => defaults.value.textAlign,
);
const fontWeight = useStyleProperty(
  () => props.element,
  "fontWeight",
  (value: Value): value is FontWeight => value === "regular" || value === "bold",
  () => defaults.value.fontWeight,
);
const fontStyle = useStyleProperty(
  () => props.element,
  "fontStyle",
  (value: Value): value is FontStyle => value === "normal" || value === "italic",
  () => defaults.value.fontStyle,
);
const color = useStyleProperty(
  () => props.element,
  "color",
  isColorReference,
  () => defaultColor.value,
);
const background = useStyleProperty(
  () => props.element,
  "background",
  isColorReference,
  () => defaultBackground.value,
);

function isColorReference(value: Value): value is ReferenceValue {
  return isReferenceValue(value) && value.tab === "color";
}

function colorReference(key: string | undefined) {
  return key === undefined ? undefined : referenceValue("color", key);
}

const fontSizeValue = computed({
  get: () => fontSize.value ?? defaults.value.fontSize,
  set: (value: number) => (fontSize.value = value),
});

const textAlignValue = computed({
  get: () => textAlign.value ?? defaults.value.textAlign,
  set: (value: TextAlign) => (textAlign.value = value),
});

const bold = computed({
  get: () => fontWeight.value === "bold",
  set: (value: boolean) => (fontWeight.value = value ? "bold" : "regular"),
});

const italic = computed({
  get: () => fontStyle.value === "italic",
  set: (value: boolean) => (fontStyle.value = value ? "italic" : "normal"),
});

const colorKey = computed({
  get: () => color.value?.key ?? UNSET,
  set: (key: string) => (color.value = colorReference(key || undefined)),
});

const backgroundKey = computed({
  get: () => background.value?.key ?? UNSET,
  set: (key: string) => (background.value = colorReference(key || undefined)),
});

const alignOptions = computed<ChoiceOption<TextAlign>[]>(() => [
  { value: "start", label: t("elementDialog.alignStart"), icon: IconAlignLeft },
  { value: "center", label: t("elementDialog.alignCenter"), icon: IconAlignCenter },
  { value: "end", label: t("elementDialog.alignEnd"), icon: IconAlignRight },
]);

function colorOptions(current: string, unset: ReferenceValue | undefined, unsetLabel: string): ChoiceOption<string>[] {
  const keys = sheetStore.colors.map((sheetColor) => sheetColor.key);
  const missing = keys.includes(current) || current === UNSET ? [] : [current];
  return [...(unset === undefined ? [{ value: UNSET, label: unsetLabel }] : []), ...[...keys, ...missing].map((key) => ({ value: key, label: key }))];
}

const foregroundOptions = computed(() => colorOptions(colorKey.value, defaultColor.value, t("elementDialog.automaticColor")));
const backgroundOptions = computed(() => colorOptions(backgroundKey.value, defaultBackground.value, t("elementDialog.noBackground")));

function swatchOf(key: string) {
  return renderedColorOf(key);
}

function hintOf(property: { editable: boolean }) {
  return property.editable ? undefined : t("elementDialog.setByStyle");
}
</script>

<template>
  <template v-if="hasText">
    <NumberField
      v-model="fontSizeValue"
      :label="t('elementDialog.fontSize')"
      :hint="hintOf(fontSize)"
      unit="pt"
      :min="MIN_FONT_SIZE"
      :max="MAX_FONT_SIZE"
      :step="0.5"
      :disabled="!fontSize.editable"
    />
    <SelectField
      v-model="textAlignValue"
      :label="t('elementDialog.alignment')"
      :hint="hintOf(textAlign)"
      :options="alignOptions"
      :disabled="!textAlign.editable"
    />
  </template>
  <SelectField v-model="colorKey" :label="t('elementDialog.color')" :hint="hintOf(color)" :options="foregroundOptions" :disabled="!color.editable">
    <template #label="{ option }">
      <span v-if="option.value === UNSET">{{ option.label }}</span>
      <span v-else class="style-settings__color">
        <ColorSwatch v-if="swatchOf(option.value)" :color="swatchOf(option.value) ?? ''" />
        <code>{{ option.label }}</code>
      </span>
    </template>
  </SelectField>
  <SelectField
    v-model="backgroundKey"
    :label="t('elementDialog.background')"
    :hint="hintOf(background)"
    :options="backgroundOptions"
    :disabled="!background.editable"
  >
    <template #label="{ option }">
      <span v-if="option.value === UNSET">{{ option.label }}</span>
      <span v-else class="style-settings__color">
        <ColorSwatch v-if="swatchOf(option.value)" :color="swatchOf(option.value) ?? ''" />
        <code>{{ option.label }}</code>
      </span>
    </template>
  </SelectField>
  <template v-if="hasText">
    <CheckboxField v-model="bold" :label="t('elementDialog.bold')" :hint="hintOf(fontWeight)" :disabled="!fontWeight.editable" />
    <CheckboxField v-model="italic" :label="t('elementDialog.italic')" :hint="hintOf(fontStyle)" :disabled="!fontStyle.editable" />
  </template>
  <ScriptField
    v-model="style"
    class="style-settings__expression"
    :label="t('elementDialog.styleExpression')"
    :hint="t('elementDialog.styleHint', { example: '{color: #color.red}' })"
    :error="message(errors.style)"
    data-field="style"
    mode="expression"
    type="map"
    style-place="element"
  />
</template>

<style lang="scss" scoped>
.style-settings__color {
  @include flex(row, flex-start, center, var(--space-xs));
}

.style-settings__expression {
  grid-column: 1 / -1;
}
</style>
