<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ListboxSelect from "@/components/ui/ListboxSelect.vue";
import { useNumberChoices } from "@/composables/use-number-choices";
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

const number = useNumberChoices(
  () => (props.control.kind === "number" ? { value: props.control.value, range: props.control.range } : { value: 0, range: undefined }),
  (next) => {
    if (props.control.kind === "number") {
      emit("change", props.control.valueSpan, next);
    }
  },
);

function toggle(event: Event) {
  const { control } = props;
  if (control.kind === "checkbox" && control.valueSpan !== undefined) {
    emit("change", control.valueSpan, (event.target as HTMLInputElement).checked);
  }
}

const numberOptions = computed(() => number.options.value?.map((option) => ({ value: String(option), label: formatValue(option) })));
const choices = computed(() => (props.control.kind === "select" ? props.control.choices.map((choice) => ({ value: choice.key, label: choice.label })) : []));

function choose(key: string) {
  const { control } = props;
  if (control.kind === "select") {
    emit("change", control.valueSpan, key);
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
      @click="number.step(-1)"
    >
      <IconMinus aria-hidden="true" />
    </button>
    <ListboxSelect
      v-if="numberOptions"
      class="inline-control__select"
      variant="sheet"
      :chevron="false"
      :model-value="String(control.value)"
      :options="numberOptions"
      :aria-label="control.name"
      @update:model-value="number.set(Number($event))"
    />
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
      @change="number.commitInput"
    />
    <button
      v-if="control.buttons"
      type="button"
      class="inline-control__step"
      :aria-label="t('sheet.increaseNamed', { name: control.name })"
      :disabled="control.value >= control.range.max"
      @click="number.step(1)"
    >
      <IconPlus aria-hidden="true" />
    </button>
  </span>

  <ListboxSelect
    v-else
    class="inline-control inline-control--select inline-control__select"
    variant="sheet"
    :model-value="control.value"
    :options="choices"
    :aria-label="control.name"
    @update:model-value="choose"
  />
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

  &:has(:focus-visible) {
    outline: 2px solid var(--color-focus-ring);
    outline-offset: 1px;
  }
}

.inline-control__select {
  --listbox-select-padding: 0 0.3em;
  --listbox-select-align: center;
  --listbox-select-focus-ring: none;
  min-width: 1.5em;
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
