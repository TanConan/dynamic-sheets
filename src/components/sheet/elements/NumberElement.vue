<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { controlId } from "@/components/sheet/sheet-ids";
import SelectButton from "@/components/ui/SelectButton.vue";
import { useCenteredPicker } from "@/composables/use-centered-picker";
import { useElementLabels } from "@/composables/use-element-labels";
import { useNumberChoices } from "@/composables/use-number-choices";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { ElementOfType } from "@/model/elements";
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
const { centerSelectedOptionOnOpen, resetWhenFocusLeaves } = useCenteredPicker();

const range = computed(() => script.rangeOf(props.element.id));
const value = computed(() => {
  const current = script.valueOf(props.element.id);
  return typeof current === "number" ? current : 0;
});

const { options, set, commitInput, step } = useNumberChoices(
  () => ({ value: value.value, range: range.value?.ok ? range.value.value : undefined }),
  (next) => sheetStore.setValue(props.element.id, next),
);
</script>

<template>
  <div class="number-element">
    <span v-if="range === undefined || !range.ok" class="number-element__control" :title="range && !range.ok ? errorMessage(range.error) : undefined">
      <output class="number-element__value">{{ formatValue(value) }}</output>
    </span>

    <span v-else class="number-element__control">
      <button
        v-if="element.stepButtons"
        type="button"
        class="number-element__step"
        :aria-label="t('sheet.decrease')"
        :disabled="value <= range.value.min"
        @click="step(-1)"
      >
        <IconMinus aria-hidden="true" />
      </button>
      <select
        v-if="options"
        :id="controlId(element.id)"
        class="number-element__select"
        :value="String(value)"
        :aria-label="fallbackName"
        @change="set(Number(($event.target as HTMLSelectElement).value))"
        @focusin="centerSelectedOptionOnOpen"
        @focusout="resetWhenFocusLeaves"
      >
        <SelectButton />
        <option v-for="option in options" :key="option" :value="String(option)">{{ formatValue(option) }}</option>
      </select>
      <input
        v-else
        :id="controlId(element.id)"
        class="number-element__input"
        type="number"
        inputmode="decimal"
        :value="value"
        :min="range.value.min"
        :max="range.value.max"
        :step="range.value.step"
        :aria-label="fallbackName"
        @change="commitInput"
      />
      <button
        v-if="element.stepButtons"
        type="button"
        class="number-element__step"
        :aria-label="t('sheet.increase')"
        :disabled="value >= range.value.max"
        @click="step(1)"
      >
        <IconPlus aria-hidden="true" />
      </button>
    </span>
  </div>
</template>

<style lang="scss" scoped>
.number-element {
  height: 100%;
  container-type: size;
}

// Without a valid range there is nothing to choose from; the value is still shown (the error badge reports the range).
.number-element__value {
  @include flex(row, var(--text-align, center), center);
  flex: 1;
  min-width: 0;
}

// One frame around the optional buttons and the value; the focus ring is drawn on the frame.
.number-element__control {
  @include flex(row, stretch, stretch);
  width: 100%;
  height: 100%;
  border: 0.2mm solid var(--sheet-border);
  border-radius: 1mm;

  &:has(:is(.number-element__select, .number-element__input):focus-visible) {
    outline: 2px solid var(--color-focus-ring);
    outline-offset: 2px;
  }
}

.number-element__select,
.number-element__input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;

  &:focus-visible {
    outline: none;
  }
}

.number-element__select {
  @include flex(row, var(--text-align, center), center);
  padding: 0 1mm;
  cursor: pointer;

  &,
  &::picker(select) {
    appearance: base-select;
  }

  @include sheet-picker;

  &::picker-icon {
    display: none;
  }

  :deep(.select-button) {
    justify-content: var(--text-align, center);
  }
}

.number-element__input {
  appearance: textfield;

  &::-webkit-inner-spin-button {
    appearance: none;
  }
}

// The buttons are at most square and never take more than 30 % of the width each; the icon follows the font size.
.number-element__step {
  @include flex(row, center, center);
  flex-shrink: 0;
  width: min(100cqh, 30cqw);
  border-radius: 1mm;
  color: var(--sheet-primary);

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  svg {
    width: min(1.2em, 70%);
    height: auto;
    aspect-ratio: 1;
  }
}

// Too narrow for buttons: only the value remains.
@container (width < 4em) {
  .number-element__step {
    display: none;
  }
}
</style>
