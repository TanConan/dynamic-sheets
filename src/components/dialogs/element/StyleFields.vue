<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ColorSelectField from "@/components/dialogs/element/ColorSelectField.vue";
import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useStyleFields, type StyleDefaults } from "@/composables/use-style-fields";
import { BOX_STYLE_PROPERTIES, TEXT_STYLE_PROPERTIES } from "@/model/elements";
import {
  BORDER_STYLES,
  isReferenceValue,
  TEXT_ALIGNS,
  type BorderStyle,
  type FontStyle,
  type FontWeight,
  type ReferenceValue,
  type StylePropertyName,
  type TextAlign,
  type Value,
} from "@/script";
import { useSheetStore } from "@/stores/sheet-store";
import IconAlignCenter from "~icons/lucide/align-center";
import IconAlignLeft from "~icons/lucide/align-left";
import IconAlignRight from "~icons/lucide/align-right";

const props = defineProps<{
  source: string;
  defaults: StyleDefaults;
  properties: ReadonlySet<StylePropertyName>;
  ownKey?: string;
}>();

const emit = defineEmits<{
  "update:source": [source: string];
}>();

const MIN_FONT_SIZE = 4;
const MAX_FONT_SIZE = 96;
const MAX_LENGTH = 50;
const NO_STYLE = "";

const { t } = useI18n();
const sheetStore = useSheetStore();

const { namedStyle, property } = useStyleFields({
  source: () => props.source,
  write: (next) => emit("update:source", next),
  defaults: () => props.defaults,
});

const isNumber = (value: Value): value is number => typeof value === "number";
const isLength = (value: Value): value is number => typeof value === "number" && value >= 0;
const isBoolean = (value: Value): value is boolean => typeof value === "boolean";
const isColorReference = (value: Value): value is ReferenceValue => isReferenceValue(value) && value.tab === "color";

const fontSize = property("fontSize", (value: Value): value is number => isNumber(value) && value > 0);
const textAlign = property("textAlign", (value: Value): value is TextAlign => (TEXT_ALIGNS as readonly Value[]).includes(value));
const fontWeight = property("fontWeight", (value: Value): value is FontWeight => value === "regular" || value === "bold");
const fontStyle = property("fontStyle", (value: Value): value is FontStyle => value === "normal" || value === "italic");
const color = property("color", isColorReference);
const background = property("background", isColorReference);
const borderWidth = property("borderWidth", isLength);
const borderStyle = property("borderStyle", (value: Value): value is BorderStyle => (BORDER_STYLES as readonly Value[]).includes(value));
const borderColor = property("borderColor", isColorReference);
const borderRadius = property("borderRadius", isLength);
const boxBackground = property("boxBackground", isColorReference);
const padding = property("padding", isLength);
const arrowStart = property("arrowStart", isBoolean);
const arrowEnd = property("arrowEnd", isBoolean);

const shows = (name: StylePropertyName) => props.properties.has(name);
const showsText = computed(() => TEXT_STYLE_PROPERTIES.some(shows));
const showsBox = computed(() => BOX_STYLE_PROPERTIES.some(shows));

function numberModel(field: { value: number | undefined }, fallback: () => number) {
  return computed({
    get: () => field.value ?? fallback(),
    set: (value: number) => (field.value = value),
  });
}

function switchModel(field: { value: boolean | undefined }) {
  return computed({
    get: () => field.value ?? false,
    set: (value: boolean) => (field.value = value),
  });
}

const fontSizeValue = numberModel(fontSize, () => props.defaults.fontSize);
const borderWidthValue = numberModel(borderWidth, () => props.defaults.borderWidth);
const borderRadiusValue = numberModel(borderRadius, () => props.defaults.borderRadius);
const paddingValue = numberModel(padding, () => props.defaults.padding);
const arrowStartValue = switchModel(arrowStart);
const arrowEndValue = switchModel(arrowEnd);

const textAlignValue = computed({
  get: () => textAlign.value ?? props.defaults.textAlign,
  set: (value: TextAlign) => (textAlign.value = value),
});

const borderStyleValue = computed({
  get: () => borderStyle.value ?? props.defaults.borderStyle,
  set: (value: BorderStyle) => (borderStyle.value = value),
});

const bold = computed({
  get: () => fontWeight.value === "bold",
  set: (value: boolean) => (fontWeight.value = value ? "bold" : "regular"),
});

const italic = computed({
  get: () => fontStyle.value === "italic",
  set: (value: boolean) => (fontStyle.value = value ? "italic" : "normal"),
});

const alignOptions = computed<ChoiceOption<TextAlign>[]>(() => [
  { value: "start", label: t("elementDialog.alignStart"), icon: IconAlignLeft },
  { value: "center", label: t("elementDialog.alignCenter"), icon: IconAlignCenter },
  { value: "end", label: t("elementDialog.alignEnd"), icon: IconAlignRight },
]);

const borderStyleOptions = computed<ChoiceOption<BorderStyle>[]>(() =>
  BORDER_STYLES.map((value) => ({ value, label: t(`styleFields.borderStyles.${value}`) })),
);

const namedStyleOptions = computed((): ChoiceOption<string>[] => {
  const keys = sheetStore.styles.map((style) => style.key).filter((key) => key !== props.ownKey);
  const current = namedStyle.value;
  const missing = current === NO_STYLE || keys.includes(current) ? [] : [current];
  return [{ value: NO_STYLE, label: t("styleFields.noNamedStyle") }, ...[...keys, ...missing].map((key) => ({ value: key, label: key }))];
});

function contentOf(key: string) {
  const style = sheetStore.findStyle(key);
  return style === undefined ? undefined : { style: style.style };
}

function hintOf(field: { editable: boolean }) {
  return field.editable ? undefined : t("elementDialog.setByStyle");
}
</script>

<template>
  <div class="style-fields">
    <FieldGroup :columns="2">
      <SelectField
        v-model="namedStyle.value"
        class="style-fields__named"
        :label="t('styleFields.namedStyle')"
        :hint="namedStyle.editable ? t('styleFields.namedStyleHint') : t('elementDialog.setByStyle')"
        :options="namedStyleOptions"
        :disabled="!namedStyle.editable"
      >
        <template #label="{ option }">
          <span v-if="option.value === NO_STYLE">{{ option.label }}</span>
          <span v-else class="style-fields__style">
            <StylePreview :content="contentOf(option.value)" :title="option.label" />
            <code>{{ option.label }}</code>
          </span>
        </template>
      </SelectField>
    </FieldGroup>

    <FieldGroup v-if="showsText" :legend="t('styleFields.text')" :columns="2">
      <NumberField
        v-if="shows('fontSize')"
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
        v-if="shows('textAlign')"
        v-model="textAlignValue"
        :label="t('elementDialog.alignment')"
        :hint="hintOf(textAlign)"
        :options="alignOptions"
        :disabled="!textAlign.editable"
      />
      <ColorSelectField
        v-if="shows('color')"
        v-model="color.value"
        :label="t('elementDialog.color')"
        :hint="hintOf(color)"
        :unset-label="defaults.color === undefined ? t('elementDialog.automaticColor') : undefined"
        :disabled="!color.editable"
      />
      <ColorSelectField
        v-if="shows('background')"
        v-model="background.value"
        :label="t('elementDialog.background')"
        :hint="hintOf(background)"
        :unset-label="defaults.background === undefined ? t('elementDialog.noBackground') : undefined"
        :disabled="!background.editable"
      />
      <CheckboxField v-if="shows('fontWeight')" v-model="bold" :label="t('elementDialog.bold')" :hint="hintOf(fontWeight)" :disabled="!fontWeight.editable" />
      <CheckboxField v-if="shows('fontStyle')" v-model="italic" :label="t('elementDialog.italic')" :hint="hintOf(fontStyle)" :disabled="!fontStyle.editable" />
    </FieldGroup>

    <FieldGroup v-if="showsBox" :legend="t('styleFields.box')" :columns="2">
      <NumberField
        v-if="shows('borderWidth')"
        v-model="borderWidthValue"
        :label="t('styleFields.borderWidth')"
        :hint="hintOf(borderWidth)"
        unit="pt"
        :min="0"
        :max="MAX_LENGTH"
        :step="0.25"
        :disabled="!borderWidth.editable"
      />
      <SelectField
        v-if="shows('borderStyle')"
        v-model="borderStyleValue"
        :label="t('styleFields.borderStyle')"
        :hint="hintOf(borderStyle)"
        :options="borderStyleOptions"
        :disabled="!borderStyle.editable"
      />
      <ColorSelectField
        v-if="shows('borderColor')"
        v-model="borderColor.value"
        :label="t('styleFields.borderColor')"
        :hint="hintOf(borderColor)"
        :disabled="!borderColor.editable"
      />
      <NumberField
        v-if="shows('borderRadius')"
        v-model="borderRadiusValue"
        :label="t('styleFields.borderRadius')"
        :hint="hintOf(borderRadius)"
        unit="pt"
        :min="0"
        :max="MAX_LENGTH"
        :step="0.5"
        :disabled="!borderRadius.editable"
      />
      <ColorSelectField
        v-if="shows('boxBackground')"
        v-model="boxBackground.value"
        :label="t('styleFields.boxBackground')"
        :hint="hintOf(boxBackground)"
        :unset-label="defaults.boxBackground === undefined ? t('elementDialog.noBackground') : undefined"
        :disabled="!boxBackground.editable"
      />
      <NumberField
        v-if="shows('padding')"
        v-model="paddingValue"
        :label="t('styleFields.padding')"
        :hint="hintOf(padding)"
        unit="pt"
        :min="0"
        :max="MAX_LENGTH"
        :step="0.5"
        :disabled="!padding.editable"
      />
      <CheckboxField
        v-if="shows('arrowStart')"
        v-model="arrowStartValue"
        :label="t('styleFields.arrowStart')"
        :hint="hintOf(arrowStart)"
        :disabled="!arrowStart.editable"
      />
      <CheckboxField
        v-if="shows('arrowEnd')"
        v-model="arrowEndValue"
        :label="t('styleFields.arrowEnd')"
        :hint="hintOf(arrowEnd)"
        :disabled="!arrowEnd.editable"
      />
    </FieldGroup>
  </div>
</template>

<style lang="scss" scoped>
// The friendly fields of a style source: the named style it builds on, then its text and box properties. Only the
// fields of `properties` are shown; each writes into the source and shows the value it falls back to.
.style-fields {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

.style-fields__named {
  grid-column: 1 / -1;
}

.style-fields__style {
  @include flex(row, flex-start, center, var(--space-xs));
}
</style>
