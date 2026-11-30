<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ListboxSelect from "@/components/ui/ListboxSelect.vue";
import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import { useNumberChoices } from "@/composables/use-number-choices";
import type { NumberRangeValues } from "@/model/number-options";
import { formatValue } from "@/script";
import IconMinus from "~icons/lucide/minus";
import IconPlus from "~icons/lucide/plus";

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  value: number;
  range: NumberRangeValues;
  buttons: boolean;
  label?: string;
}>();

const emit = defineEmits<{
  change: [value: number];
}>();

const { t } = useI18n();
const { rootClass, rootStyle, controlAttrs } = useForwardedAttrs();

const { options, set, commitInput, step } = useNumberChoices(
  () => ({ value: props.value, range: props.range }),
  (next) => emit("change", next),
);

const listOptions = computed(() => options.value?.map((option) => ({ value: String(option), label: formatValue(option) })));
const decreaseLabel = computed(() => (props.label === undefined ? t("sheet.decrease") : t("sheet.decreaseNamed", { name: props.label })));
const increaseLabel = computed(() => (props.label === undefined ? t("sheet.increase") : t("sheet.increaseNamed", { name: props.label })));
</script>

<template>
  <span class="sheet-number-input" :class="rootClass" :style="rootStyle">
    <button v-if="buttons" type="button" class="sheet-number-input__step" :aria-label="decreaseLabel" :disabled="value <= range.min" @click="step(-1)">
      <IconMinus aria-hidden="true" />
    </button>
    <ListboxSelect
      v-if="listOptions"
      v-bind="controlAttrs"
      class="sheet-number-input__select"
      variant="sheet"
      :chevron="false"
      :model-value="String(value)"
      :options="listOptions"
      :aria-label="label"
      @update:model-value="set(Number($event))"
    />
    <input
      v-else
      v-bind="controlAttrs"
      class="sheet-number-input__input"
      type="number"
      inputmode="decimal"
      :value="value"
      :min="range.min"
      :max="range.max"
      :step="range.step"
      :aria-label="label"
      @change="commitInput"
    />
    <button v-if="buttons" type="button" class="sheet-number-input__step" :aria-label="increaseLabel" :disabled="value >= range.max" @click="step(1)">
      <IconPlus aria-hidden="true" />
    </button>
  </span>
</template>

<style lang="scss" scoped>
// The number control of the sheet – used by number elements and inline numbers in textareas: one frame around the
// optional −/+ buttons and the value, with the focus ring on the frame. The parent sets its size; the width of the
// buttons comes from `--sheet-number-input-step-width`.
.sheet-number-input {
  @include sheet-control-frame;
  display: inline-flex;
  align-items: stretch;
  vertical-align: middle;

  &:has(:focus-visible) {
    @include focus-ring(1px);
  }
}

.sheet-number-input__select,
.sheet-number-input__input {
  flex: 1;
  min-width: 1.5em;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;

  &:focus-visible {
    outline: none;
  }
}

.sheet-number-input__select {
  --listbox-select-padding: 0 0.3em;
  --listbox-select-align: var(--text-align, center);
  --listbox-select-focus-ring: none;
}

.sheet-number-input__input {
  width: 3em;
  appearance: textfield;

  &::-webkit-inner-spin-button {
    appearance: none;
  }
}

// The icon follows the font size but never fills more than 70 % of the button.
.sheet-number-input__step {
  @include flex(row, center, center);
  flex-shrink: 0;
  width: var(--sheet-number-input-step-width, 1.25em);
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
</style>
