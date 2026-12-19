<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { useControlActions } from "@/components/sheet/control-actions";
import { valueLabel } from "@/components/sheet/rendered-parts";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import { provideStaticTags } from "@/components/sheet/tag-tooltips";
import SheetCheckbox from "@/components/ui/SheetCheckbox.vue";
import SheetChoice from "@/components/ui/SheetChoice.vue";
import SheetNumberInput from "@/components/ui/SheetNumberInput.vue";
import { numberParts, stringParts, type InlineControl, type Span, type Value } from "@/script";

const props = defineProps<{
  control: InlineControl;
}>();

const actions = useControlActions();
const isDisabled = computed(() => actions?.disabled() === true || props.control.disabled === true);

function change(span: Span, value: Value) {
  actions?.change(span, value);
}

const { t } = useI18n();

const label = computed(() => props.control.name ?? t(`elements.types.${props.control.kind}`));

function toggle(checked: boolean) {
  const { control } = props;
  if (control.kind === "checkbox" && control.valueSpan !== undefined) {
    change(control.valueSpan, checked);
  }
}

const choices = computed(() => (props.control.kind === "choice" ? props.control.choices : []));
const options = computed(() => choices.value.map((choice) => ({ value: choice.key, label: valueLabel(choice.label) })));

provideStaticTags();

function choiceLabel(key: string) {
  return choices.value.find((choice) => choice.key === key)?.label ?? key;
}

function preview(value: number) {
  const { control } = props;
  if (control.kind === "number" && control.valueSpan !== undefined) {
    actions?.preview(control.valueSpan, value);
  }
}

function changeNumber(value: number) {
  const { control } = props;
  if (control.kind === "number" && control.valueSpan !== undefined) {
    change(control.valueSpan, value);
  }
}

function choose(key: string) {
  const { control } = props;
  if (control.kind === "choice") {
    change(control.valueSpan, key);
  }
}
</script>

<template>
  <SheetCheckbox
    v-if="control.kind === 'checkbox'"
    class="inline-control inline-control--checkbox"
    data-control
    :checked="control.checked"
    :display="control.display"
    :disabled="isDisabled || control.valueSpan === undefined"
    :aria-label="label"
    @change="toggle"
  />

  <SheetNumberInput
    v-else-if="control.kind === 'number'"
    class="inline-control"
    :class="{ 'inline-control--bar': control.display === 'progress' }"
    data-control
    layout="inline"
    :bar-width="control.width"
    :value="control.value"
    :range="control.range"
    :buttons="control.buttons"
    :display="control.display"
    :segments="control.segments"
    :label="label"
    :readonly="control.valueSpan === undefined"
    :disabled="isDisabled"
    :format="control.format"
    @preview="preview"
    @change="changeNumber"
    @cancel="actions?.cancel()"
  >
    <template #value="{ value }">
      <RenderedValue :parts="numberParts(value, control.format)" />
    </template>
  </SheetNumberInput>

  <SheetChoice
    v-else
    class="inline-control"
    :class="`inline-control--${control.display}`"
    data-control
    :value="control.value"
    :options="options"
    :display="control.display"
    :label="label"
    :disabled="isDisabled"
    @change="choose"
  >
    <template #label="{ option }">
      <RenderedValue :parts="stringParts(choiceLabel(option.value))" />
    </template>
  </SheetChoice>
</template>

<style lang="scss" scoped>
// Inline controls sit in the running text of a textarea: they take its font and line height, and the text inside them
// sits on the baseline of the line, so a framed control is exactly one line high. Nothing may add height around that
// line: the frame is drawn without taking space (`sheet-control-frame`). The value inside a control is centered,
// independent of the alignment of the text around it.
.inline-control {
  --text-align: center;

  font: inherit;
  text-align: center;
}

// A checkbox has no text of its own: it is as large as the font and centered on the height of capital letters.
.inline-control--checkbox {
  --sheet-checkbox-size: 1em;

  margin: 0 0.1em;
  vertical-align: calc((1cap - var(--sheet-checkbox-size)) / 2);
}

// A number lines up with the text by itself (`layout="inline"` of SheetNumberInput); a bar keeps a little distance.
.inline-control--bar {
  margin: 0 0.1em;
}

.inline-control--dropdown {
  --listbox-select-align: center;
  min-width: 1.5em;
}

.inline-control--radio {
  margin: 0 0.1em;
}
</style>
