<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { controlId } from "@/components/sheet/sheet-ids";
import SelectButton from "@/components/ui/SelectButton.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { ElementOfType } from "@/model/elements";
import { clampToRange, numberOptions } from "@/model/number-options";
import { formatValue } from "@/script";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconMinus from "~icons/lucide/minus";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  element: ElementOfType<"number">;
}>();

const { t } = useI18n();
const script = useScriptStore();
const sheetStore = useSheetStore();
const errorMessage = useScriptErrorMessage();
const { fallbackName } = useElementLabels(() => props.element);

const range = computed(() => script.rangeOf(props.element.id));
const value = computed(() => {
  const current = script.valueOf(props.element.id);
  return typeof current === "number" ? current : 0;
});

const options = computed(() => {
  if (!range.value?.ok) {
    return undefined;
  }
  const values = numberOptions(range.value.value);
  return values === undefined || values.includes(value.value) ? values : [...values, value.value].toSorted((a, b) => a - b);
});

function setValue(next: number) {
  if (Number.isNaN(next)) {
    return;
  }
  sheetStore.setValue(props.element.id, range.value?.ok ? clampToRange(next, range.value.value) : next);
}

function step(direction: 1 | -1) {
  if (range.value?.ok) {
    setValue(value.value + direction * range.value.value.step);
  }
}
</script>

<template>
  <div class="number-element">
    <output v-if="range === undefined || !range.ok" class="number-element__invalid" :title="range && !range.ok ? errorMessage(range.error) : undefined">
      {{ formatValue(value) }}<span class="number-element__error">?</span>
    </output>

    <select
      v-else-if="options"
      :id="controlId(element.id)"
      class="number-element__select"
      :value="String(value)"
      :aria-label="fallbackName"
      @change="setValue(Number(($event.target as HTMLSelectElement).value))"
    >
      <SelectButton />
      <option v-for="option in options" :key="option" :value="String(option)">{{ formatValue(option) }}</option>
    </select>

    <span v-else class="number-element__stepper">
      <button type="button" class="number-element__step" :aria-label="t('sheet.decrease')" :disabled="value <= range.value.min" @click="step(-1)">
        <IconMinus aria-hidden="true" />
      </button>
      <input
        :id="controlId(element.id)"
        class="number-element__input"
        type="number"
        inputmode="decimal"
        :value="value"
        :min="range.value.min"
        :max="range.value.max"
        :step="range.value.step"
        :aria-label="fallbackName"
        @change="setValue(($event.target as HTMLInputElement).valueAsNumber)"
      />
      <button type="button" class="number-element__step" :aria-label="t('sheet.increase')" :disabled="value >= range.value.max" @click="step(1)">
        <IconPlus aria-hidden="true" />
      </button>
    </span>
  </div>
</template>

<style lang="scss" scoped>
.number-element {
  height: 100%;
}

.number-element__invalid {
  @include flex(row, center, center, 0.5mm);
  height: 100%;
}

.number-element__error {
  color: var(--color-danger);
}

.number-element__select,
.number-element__stepper {
  width: 100%;
  height: 100%;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;
  background: transparent;
  color: inherit;
}

.number-element__select {
  @include flex(row, center, center);
  padding: 0 1mm;
  font: inherit;
  text-align: center;
  cursor: pointer;

  &,
  &::picker(select) {
    appearance: base-select;
  }

  &::picker-icon {
    display: none;
  }

  :deep(.select-button) {
    justify-content: center;
  }

  &::picker(select) {
    max-height: 60dvh;
    padding: var(--space-2xs);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-lg);
    font-size: var(--font-size-md);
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

.number-element__stepper {
  @include flex(row, stretch, stretch);

  &:has(.number-element__input:focus-visible) {
    outline: 2px solid var(--color-focus-ring);
    outline-offset: 2px;
  }
}

.number-element__input {
  flex: 1;
  min-width: 0;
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

.number-element__step {
  @include flex(row, center, center);
  flex-shrink: 0;
  aspect-ratio: 1;
  border-radius: 1mm;
  color: var(--sheet-primary);

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  svg {
    width: 60%;
    height: 60%;
  }
}
</style>
