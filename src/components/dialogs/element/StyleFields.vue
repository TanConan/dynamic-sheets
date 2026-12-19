<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ColorSelectField from "@/components/dialogs/element/ColorSelectField.vue";
import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import ToggleChipsField from "@/components/ui/ToggleChipsField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { TOGGLE_STYLE_KEYS, useStyleFields, type StyleDefaults, type StyleToggle } from "@/composables/use-style-fields";
import { BLOCK_STYLE_PROPERTIES, BOX_STYLE_PROPERTIES, TEXT_STYLE_PROPERTIES } from "@/model/elements";
import {
  BORDER_SIDES,
  BORDER_STYLES,
  COUNTER_MARKERS,
  isMapValue,
  isReferenceValue,
  TEXT_ALIGNS,
  type BorderSide,
  type BorderStyle,
  type CounterMarker,
  type ReferenceValue,
  type StylePropertyName,
  type TextAlign,
  type Value,
} from "@/script";
import { useSheetStore } from "@/stores/sheet-store";
import IconAlignCenter from "~icons/lucide/align-center";
import IconAlignLeft from "~icons/lucide/align-left";
import IconAlignRight from "~icons/lucide/align-right";

export type StyleFieldGroup = "named" | "text" | "box" | "block";

const props = defineProps<{
  source: string;
  defaults: StyleDefaults;
  properties: ReadonlySet<StylePropertyName>;
  groups: readonly StyleFieldGroup[];
  ownKey?: string;
}>();

const emit = defineEmits<{
  "update:source": [source: string];
}>();

const MIN_FONT_SIZE = 4;
const MAX_FONT_SIZE = 96;
const MAX_LENGTH = 50;
const MAX_INDENT = 10;
const MAX_MARKER_START = 999;
const NO_MARKER = "";
const GLYPH_MARKERS = ["•", "◦", "▪", "–", "✓", "→"];
const COUNTER_NAMES: Readonly<Record<CounterMarker, string>> = { "1": "decimal", a: "lowerAlpha", A: "upperAlpha", i: "lowerRoman", I: "upperRoman" };

const { t } = useI18n();
const sheetStore = useSheetStore();

const { references, property, toggle } = useStyleFields({
  source: () => props.source,
  write: (next) => emit("update:source", next),
  defaults: () => props.defaults,
  ownKey: () => props.ownKey,
});

const isLength = (value: Value): value is number => typeof value === "number" && value >= 0;
const isWholeNumber = (value: Value): value is number => Number.isInteger(value);
const isBoolean = (value: Value): value is boolean => typeof value === "boolean";
const isString = (value: Value): value is string => typeof value === "string";
const isColorReference = (value: Value): value is ReferenceValue => isReferenceValue(value) && value.tab === "color";
const isSides = (value: Value): value is ReadonlyMap<string, Value> =>
  isMapValue(value) && [...value.keys()].every((key) => (BORDER_SIDES as readonly string[]).includes(key));

const fontSize = property("fontSize", (value: Value): value is number => typeof value === "number" && value > 0);
const textAlign = property("textAlign", (value: Value): value is TextAlign => (TEXT_ALIGNS as readonly Value[]).includes(value));
const color = property("color", isColorReference);
const background = property("background", isColorReference);
const borderWidth = property("borderWidth", isLength);
const borderStyle = property("borderStyle", (value: Value): value is BorderStyle => (BORDER_STYLES as readonly Value[]).includes(value));
const borderColor = property("borderColor", isColorReference);
const borderSides = property("borderSides", isSides);
const borderRadius = property("borderRadius", isLength);
const boxBackground = property("boxBackground", isColorReference);
const padding = property("padding", isLength);
const arrowStart = property("arrowStart", isBoolean);
const arrowEnd = property("arrowEnd", isBoolean);
const block = property("block", isBoolean);
const marker = property("marker", isString);
const markerStart = property("markerStart", isWholeNumber);
const indent = property("indent", isWholeNumber);

const toggles: readonly { name: StyleToggle; property: StylePropertyName; field: { editable: boolean; value: boolean } }[] = [
  { name: "bold", property: "fontWeight", field: toggle("bold") },
  { name: "italic", property: "fontStyle", field: toggle("italic") },
  { name: "underline", property: "underline", field: toggle("underline") },
  { name: "strikethrough", property: "strikethrough", field: toggle("strikethrough") },
];

const shows = (name: StylePropertyName) => props.properties.has(name);
const showsGroup = (group: StyleFieldGroup) => props.groups.includes(group);
const showsText = computed(() => showsGroup("text") && TEXT_STYLE_PROPERTIES.some(shows));
const showsBox = computed(() => showsGroup("box") && BOX_STYLE_PROPERTIES.some(shows));
const showsBlock = computed(() => showsGroup("block") && BLOCK_STYLE_PROPERTIES.some(shows));

function numberModel(field: { value: number | undefined }, fallback: () => number) {
  return computed({
    get: () => field.value ?? fallback(),
    set: (value: number) => (field.value = value),
  });
}

function switchModel(field: { value: boolean | undefined }, fallback: () => boolean = () => false) {
  return computed({
    get: () => field.value ?? fallback(),
    set: (value: boolean) => (field.value = value),
  });
}

const fontSizeValue = numberModel(fontSize, () => props.defaults.fontSize);
const borderWidthValue = numberModel(borderWidth, () => props.defaults.borderWidth);
const borderRadiusValue = numberModel(borderRadius, () => props.defaults.borderRadius);
const paddingValue = numberModel(padding, () => props.defaults.padding);
const markerStartValue = numberModel(markerStart, () => props.defaults.markerStart);
const indentValue = numberModel(indent, () => props.defaults.indent);
const arrowStartValue = switchModel(arrowStart);
const arrowEndValue = switchModel(arrowEnd);
const blockValue = switchModel(block, () => props.defaults.block);

const textAlignValue = computed({
  get: () => textAlign.value ?? props.defaults.textAlign,
  set: (value: TextAlign) => (textAlign.value = value),
});

const borderStyleValue = computed({
  get: () => borderStyle.value ?? props.defaults.borderStyle,
  set: (value: BorderStyle) => (borderStyle.value = value),
});

const borderSidesValue = computed({
  get: (): readonly BorderSide[] => {
    const current = borderSides.value;
    return current === undefined ? props.defaults.borderSides : BORDER_SIDES.filter((side) => current.has(side));
  },
  set: (sides: readonly BorderSide[]) => {
    borderSides.value = new Map(BORDER_SIDES.filter((side) => sides.includes(side)).map((side) => [side, side]));
  },
});

const markerValue = computed({
  get: () => marker.value ?? (typeof props.defaults.marker === "string" ? props.defaults.marker : NO_MARKER),
  set: (value: string) => (marker.value = value === NO_MARKER ? undefined : value),
});

const alignOptions = computed<ChoiceOption<TextAlign>[]>(() => [
  { value: "start", label: t("elementDialog.alignStart"), icon: IconAlignLeft },
  { value: "center", label: t("elementDialog.alignCenter"), icon: IconAlignCenter },
  { value: "end", label: t("elementDialog.alignEnd"), icon: IconAlignRight },
]);

const borderStyleOptions = computed<ChoiceOption<BorderStyle>[]>(() =>
  BORDER_STYLES.map((value) => ({ value, label: t(`styleFields.borderStyles.${value}`) })),
);

const sideOptions = computed<ChoiceOption<BorderSide>[]>(() => BORDER_SIDES.map((value) => ({ value, label: t(`styleFields.sides.${value}`) })));

const markerOptions = computed((): ChoiceOption<string>[] => {
  const presets = [
    { value: NO_MARKER, label: t("styleFields.noMarker") },
    ...GLYPH_MARKERS.map((glyph) => ({ value: glyph, label: glyph })),
    ...COUNTER_MARKERS.map((counter) => ({ value: counter, label: t(`styleFields.counters.${COUNTER_NAMES[counter]}`) })),
  ];
  const current = markerValue.value;
  return presets.some((preset) => preset.value === current) ? presets : [...presets, { value: current, label: current }];
});

const showsToggles = computed(() => showsText.value && toggles.some((entry) => shows(entry.property)));

const namedOptions = computed((): ChoiceOption<string>[] => {
  const keys = sheetStore.styles.map((style) => style.key);
  const missing = references.value.filter((key) => !keys.includes(key));
  return [...keys, ...missing]
    .filter((key) => key !== props.ownKey && !(showsToggles.value && TOGGLE_STYLE_KEYS.has(key)))
    .map((key) => ({ value: key, label: key }));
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
    <FieldGroup v-if="showsGroup('named') && namedOptions.length > 0">
      <ToggleChipsField
        v-model="references.value"
        :label="t('styleFields.namedStyles')"
        :hint="references.editable ? t('styleFields.namedStylesHint') : t('elementDialog.setByStyle')"
        :options="namedOptions"
        :disabled="!references.editable"
      >
        <template #label="{ option }">
          <StylePreview :content="contentOf(option.value)" :title="option.label" />
          <code>{{ option.label }}</code>
        </template>
      </ToggleChipsField>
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
      <template v-for="entry in toggles" :key="entry.name">
        <CheckboxField
          v-if="shows(entry.property)"
          v-model="entry.field.value"
          :label="t(`styleFields.toggles.${entry.name}`)"
          :hint="hintOf(entry.field)"
          :disabled="!entry.field.editable"
        />
      </template>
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
      <ToggleChipsField
        v-if="shows('borderSides')"
        v-model="borderSidesValue"
        :label="t('styleFields.borderSides')"
        :hint="hintOf(borderSides)"
        :options="sideOptions"
        :disabled="!borderSides.editable"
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

    <FieldGroup v-if="showsBlock" :legend="t('styleFields.blockGroup')" :columns="2">
      <CheckboxField
        v-if="shows('block')"
        v-model="blockValue"
        class="style-fields__wide"
        variant="switch"
        :label="t('styleFields.block')"
        :hint="hintOf(block) ?? t('styleFields.blockHint')"
        :disabled="!block.editable"
      />
      <SelectField
        v-if="shows('marker')"
        v-model="markerValue"
        :label="t('styleFields.marker')"
        :hint="hintOf(marker)"
        :options="markerOptions"
        :disabled="!marker.editable"
      />
      <NumberField
        v-if="shows('markerStart')"
        v-model="markerStartValue"
        :label="t('styleFields.markerStart')"
        :hint="hintOf(markerStart)"
        :min="1"
        :max="MAX_MARKER_START"
        :step="1"
        :disabled="!markerStart.editable"
      />
      <NumberField
        v-if="shows('indent')"
        v-model="indentValue"
        :label="t('styleFields.indent')"
        :hint="hintOf(indent)"
        :min="0"
        :max="MAX_INDENT"
        :step="1"
        :disabled="!indent.editable"
      />
    </FieldGroup>
  </div>
</template>

<style lang="scss" scoped>
// The friendly fields of a style source: the named styles it builds on, then its text, box and block properties. Only
// the fields of `properties` in the given `groups` are shown; each writes into the source and shows the value it falls
// back to.
.style-fields {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

.style-fields__wide {
  grid-column: 1 / -1;
}
</style>
