<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ListboxSelect from "@/components/ui/ListboxSelect.vue";
import SheetProgressBar from "@/components/ui/SheetProgressBar.vue";
import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import { useNumberChoices } from "@/composables/use-number-choices";
import type { Orientation } from "@/model/elements";
import type { NumberRangeValues } from "@/model/number-options";
import { formatNumber, numberParts, partsText, type Display, type NumberFormat } from "@/script";
import IconMinus from "~icons/lucide/minus";
import IconPlus from "~icons/lucide/plus";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    value: number;
    range: NumberRangeValues;
    buttons: boolean;
    display?: Display<"number">;
    segments?: number;
    orientation?: Orientation;
    label?: string;
    layout: "fill" | "inline";
    barWidth?: number;
    readonly?: boolean;
    disabled?: boolean;
    format?: NumberFormat;
  }>(),
  {
    display: "dropdown",
    segments: 0,
    orientation: "horizontal",
    label: undefined,
    barWidth: undefined,
    readonly: false,
    disabled: false,
    format: undefined,
  },
);

defineSlots<{
  value?(props: { value: number }): unknown;
}>();

const emit = defineEmits<{
  preview: [value: number];
  change: [value: number];
  cancel: [];
}>();

const { t } = useI18n();
const { rootClass, rootStyle, controlAttrs } = useForwardedAttrs();

const { options, set, commitInput, step } = useNumberChoices(
  () => ({ value: props.value, range: props.range }),
  (next) => emit("change", next),
);

const listOptions = computed(() => options.value?.map((option) => ({ value: String(option), label: plainText(option) })));
const formatted = computed(() => props.format !== undefined);

function plainText(value: number) {
  return props.format === undefined ? formatNumber(value) : partsText(numberParts(value, props.format), (reference) => reference.key);
}
const vertical = computed(() => props.display === "progress" && props.orientation === "vertical");
const decreaseLabel = computed(() => (props.label === undefined ? t("sheet.decrease") : t("sheet.decreaseNamed", { name: props.label })));
const increaseLabel = computed(() => (props.label === undefined ? t("sheet.increase") : t("sheet.increaseNamed", { name: props.label })));
const style = computed(() => [rootStyle.value, props.barWidth === undefined ? {} : { "--sheet-number-input-bar-width": `${props.barWidth}em` }]);
</script>

<template>
  <span
    class="sheet-number-input"
    :class="[
      `sheet-number-input--${display}`,
      `sheet-number-input--${layout}`,
      { 'sheet-number-input--vertical': vertical, 'sheet-number-input--disabled': disabled },
      rootClass,
    ]"
    :style="style"
  >
    <button
      v-if="buttons"
      type="button"
      class="sheet-number-input__step"
      :aria-label="decreaseLabel"
      :disabled="disabled || value <= range.min"
      @click="step(-1)"
    >
      <IconMinus aria-hidden="true" />
    </button>
    <SheetProgressBar
      v-if="display === 'progress'"
      v-bind="controlAttrs"
      class="sheet-number-input__bar"
      :value="value"
      :range="range"
      :segments="segments"
      :orientation="orientation"
      :label="label"
      :readonly="readonly || disabled"
      @preview="emit('preview', $event)"
      @change="set"
      @cancel="emit('cancel')"
    />
    <ListboxSelect
      v-else-if="listOptions"
      v-bind="controlAttrs"
      class="sheet-number-input__select"
      variant="sheet"
      :chevron="false"
      :model-value="String(value)"
      :options="listOptions"
      :disabled="disabled"
      :aria-label="label"
      @update:model-value="set(Number($event))"
    >
      <template #label="{ option }">
        <slot name="value" :value="Number(option.value)">{{ option.label }}</slot>
      </template>
    </ListboxSelect>
    <span v-else class="sheet-number-input__field" :class="{ 'sheet-number-input__field--formatted': formatted }">
      <input
        v-bind="controlAttrs"
        class="sheet-number-input__input"
        type="number"
        inputmode="decimal"
        :value="value"
        :min="range.min"
        :max="range.max"
        :step="range.step"
        :disabled="disabled"
        :aria-label="label"
        @change="commitInput"
      />
      <span v-if="formatted" class="sheet-number-input__formatted" aria-hidden="true">
        <slot name="value" :value="value">{{ plainText(value) }}</slot>
      </span>
    </span>
    <button
      v-if="buttons"
      type="button"
      class="sheet-number-input__step"
      :aria-label="increaseLabel"
      :disabled="disabled || value >= range.max"
      @click="step(1)"
    >
      <IconPlus aria-hidden="true" />
    </button>
  </span>
</template>

<style lang="scss" scoped>
// The number control of the sheet – used by number elements and inline numbers in textareas: the optional −/+ buttons
// around the value, with the focus ring around all of it. As a dropdown, one frame surrounds the buttons and the value;
// as a progress bar only the bar has a frame. A vertical bar has + above and − below it.
// `layout` says where it lives: `fill` takes the size of its parent (a number element, whose border is the frame),
// `inline` sits in running text and draws its own frame.
.sheet-number-input {
  display: inline-flex;
  align-items: stretch;

  &:has(:focus-visible) {
    @include focus-ring(1px);
  }
}

.sheet-number-input--vertical {
  flex-direction: column-reverse;
}

// Filling its parent, the control is the container its buttons are sized by: at most square, never more than 30 % of
// the length each. Too short for buttons, only the value remains.
.sheet-number-input--fill {
  --sheet-number-input-step-size: min(100cqh, 30cqw);

  display: flex;
  width: 100%;
  height: 100%;
  container-type: size;

  &.sheet-number-input--vertical {
    --sheet-number-input-step-size: min(100cqw, 30cqh);
  }
}

@container (width < 4em) {
  .sheet-number-input--fill:not(.sheet-number-input--vertical) .sheet-number-input__step {
    display: none;
  }
}

@container (height < 4em) {
  .sheet-number-input--fill.sheet-number-input--vertical .sheet-number-input__step {
    display: none;
  }
}

// Inline, the value gives the control its baseline and the −/+ buttons stretch to its height. A progress bar has no
// text: it is `barWidth` em wide, as high as capital letters and sits on the baseline. Its −/+ buttons get their
// baseline and their height of one line from an invisible character, like the value of a number gives them.
.sheet-number-input--inline {
  &:not(.sheet-number-input--progress) {
    @include sheet-control-frame;
  }

  :is(.sheet-number-input__select, .sheet-number-input__field) {
    align-self: baseline;
  }

  &.sheet-number-input--progress {
    align-items: baseline;

    .sheet-number-input__bar {
      flex: none;
      width: var(--sheet-number-input-bar-width);
      height: 1cap;
    }

    .sheet-number-input__step::before {
      content: "\200b";
    }
  }
}

.sheet-number-input__bar {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

// A formatted number (`format`) is shown on top of the input while it is not focused; the focused input shows the plain
// number to type into. Both share one grid cell, so the cell is as wide as the wider of them.
.sheet-number-input__field {
  display: grid;
  grid-template-columns: minmax(max-content, 1fr);
  flex: 1;
  min-width: 1.5em;
}

.sheet-number-input__formatted {
  @include flex(row, var(--text-align, center), center);
  grid-area: 1 / 1;
  padding-inline: 0.3em;
  white-space: nowrap;
  pointer-events: none;
}

.sheet-number-input__field--formatted .sheet-number-input__input:not(:focus) {
  color: transparent;
}

.sheet-number-input__input:focus + .sheet-number-input__formatted {
  visibility: hidden;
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

// A control locked by Enabled when is dimmed like a disabled checkbox; the dropdown and the −/+ buttons dim themselves.
.sheet-number-input--disabled {
  .sheet-number-input__bar,
  .sheet-number-input__input {
    opacity: 0.6;
  }
}

.sheet-number-input__select {
  --listbox-select-padding: 0 0.3em;
  --listbox-select-align: var(--text-align, center);
  --listbox-select-focus-ring: none;
}

// The input has no width of its own (`contain`), so the cell takes the width of the formatted number; inline it is at
// least 3em wide.
.sheet-number-input__input {
  @include sheet-marker;
  grid-area: 1 / 1;
  width: 100%;
  contain: inline-size;
  appearance: textfield;

  .sheet-number-input--inline & {
    min-width: 3em;
  }

  &::-webkit-inner-spin-button {
    appearance: none;
  }
}

// The icon follows the font size but never fills more than 70 % of the button.
.sheet-number-input__step {
  @include flex(row, center, center);
  flex-shrink: 0;
  width: var(--sheet-number-input-step-size, 1.25em);
  border-radius: 1mm;
  color: $sheet-accent;

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  svg {
    width: min(1.2em, 70%);
    height: auto;
    aspect-ratio: 1;
  }

  .sheet-number-input--vertical & {
    width: auto;
    height: var(--sheet-number-input-step-size, 1.25em);

    svg {
      width: auto;
      height: min(1.2em, 70%);
    }
  }
}
</style>
