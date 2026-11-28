<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import SelectButton from "@/components/ui/SelectButton.vue";
import { useCenteredPicker } from "@/composables/use-centered-picker";
import { clampToRange, numberOptions } from "@/model/number-options";
import { formatValue, type InlineControl, type Span, type Value } from "@/script";
import IconMinus from "~icons/lucide/minus";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  control: InlineControl;
}>();

const emit = defineEmits<{
  change: [span: Span, value: Value];
}>();

const { t } = useI18n();
const { centerSelectedOptionOnOpen, resetWhenFocusLeaves } = useCenteredPicker();

const numberValues = computed(() => {
  const { control } = props;
  if (control.kind !== "number") {
    return undefined;
  }
  const values = numberOptions(control.range);
  return values === undefined || values.includes(control.value) ? values : [...values, control.value].toSorted((a, b) => a - b);
});

function setNumber(next: number) {
  const { control } = props;
  if (control.kind === "number" && !Number.isNaN(next)) {
    emit("change", control.valueSpan, clampToRange(next, control.range));
  }
}

function step(direction: 1 | -1) {
  const { control } = props;
  if (control.kind === "number") {
    setNumber(control.value + direction * control.range.step);
  }
}

function toggle(event: Event) {
  const { control } = props;
  if (control.kind === "checkbox" && control.valueSpan !== undefined) {
    emit("change", control.valueSpan, (event.target as HTMLInputElement).checked);
  }
}

function choose(event: Event) {
  const { control } = props;
  if (control.kind === "select") {
    emit("change", control.valueSpan, (event.target as HTMLSelectElement).value);
  }
}
</script>

<template>
  <input
    v-if="control.kind === 'checkbox'"
    type="checkbox"
    class="inline-control inline-control--checkbox"
    :checked="control.checked"
    :disabled="control.valueSpan === undefined"
    :aria-label="control.name"
    @change="toggle"
  />

  <span v-else-if="control.kind === 'number'" class="inline-control inline-control--number">
    <button
      v-if="control.buttons"
      type="button"
      class="inline-control__step"
      :aria-label="t('sheet.decreaseNamed', { name: control.name })"
      :disabled="control.value <= control.range.min"
      @click="step(-1)"
    >
      <IconMinus aria-hidden="true" />
    </button>
    <select
      v-if="numberValues"
      class="inline-control__select"
      :value="String(control.value)"
      :aria-label="control.name"
      @change="setNumber(Number(($event.target as HTMLSelectElement).value))"
      @focusin="centerSelectedOptionOnOpen"
      @focusout="resetWhenFocusLeaves"
    >
      <SelectButton />
      <option v-for="option in numberValues" :key="option" :value="String(option)">{{ formatValue(option) }}</option>
    </select>
    <input
      v-else
      class="inline-control__input"
      type="number"
      inputmode="decimal"
      :value="control.value"
      :min="control.range.min"
      :max="control.range.max"
      :step="control.range.step"
      :aria-label="control.name"
      @change="setNumber(($event.target as HTMLInputElement).valueAsNumber)"
    />
    <button
      v-if="control.buttons"
      type="button"
      class="inline-control__step"
      :aria-label="t('sheet.increaseNamed', { name: control.name })"
      :disabled="control.value >= control.range.max"
      @click="step(1)"
    >
      <IconPlus aria-hidden="true" />
    </button>
  </span>

  <select
    v-else
    class="inline-control inline-control--select inline-control__select"
    :value="control.value"
    :aria-label="control.name"
    @change="choose"
    @focusin="centerSelectedOptionOnOpen"
    @focusout="resetWhenFocusLeaves"
  >
    <SelectButton />
    <option v-for="choice in control.choices" :key="choice.key" :value="choice.key">{{ choice.label }}</option>
  </select>
</template>

<style lang="scss" scoped>
// Inline controls sit in the running text of a textarea: they keep the line height and follow the font size.
.inline-control {
  vertical-align: middle;
  font: inherit;
}

.inline-control--checkbox {
  width: 0.9em;
  height: 0.9em;
  margin: 0 0.1em;
  accent-color: var(--sheet-primary);
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.inline-control--number,
.inline-control--select {
  display: inline-flex;
  align-items: stretch;
  height: 1.25em;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;
  line-height: 1;

  &:has(:focus-visible),
  &:focus-visible {
    outline: 2px solid var(--color-focus-ring);
    outline-offset: 1px;
  }
}

.inline-control__select {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.5em;
  min-height: 0;
  padding: 0 0.3em;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  &,
  &::picker(select) {
    appearance: base-select;
  }

  &::picker-icon {
    color: var(--sheet-primary);
    font-size: 0.7em;
  }

  &::picker(select) {
    max-height: min(60dvh, 20rem);
    padding: var(--space-2xs);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-lg);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-regular);
    zoom: calc(1 / var(--sheet-zoom, 1));
  }

  option {
    padding: var(--space-2xs) var(--space-sm);
    border-radius: var(--radius-sm);

    &::checkmark {
      display: none;
    }

    &:checked {
      background: var(--color-primary-subtle);
      color: var(--color-primary);
    }
  }
}

// Inside the number frame the select has no frame of its own and shows only the value: an arrow would crowd short
// numbers.
.inline-control--number .inline-control__select {
  border: none;

  &:focus-visible {
    outline: none;
  }

  &::picker-icon {
    display: none;
  }
}

.inline-control__input {
  width: 3em;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: center;
  appearance: textfield;

  &:focus-visible {
    outline: none;
  }

  &::-webkit-inner-spin-button {
    appearance: none;
  }
}

.inline-control__step {
  @include flex(row, center, center);
  width: 1.25em;
  color: var(--sheet-primary);

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  svg {
    width: 0.8em;
    height: 0.8em;
  }
}
</style>
