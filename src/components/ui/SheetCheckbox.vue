<script lang="ts" setup>
import { computed } from "vue";

import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import type { Display } from "@/script";
import IconCheck from "~icons/lucide/check";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    checked: boolean;
    display?: Display<"checkbox">;
    disabled?: boolean;
  }>(),
  { display: "square-checkmark", disabled: false },
);

const emit = defineEmits<{
  change: [checked: boolean];
}>();

const { rootClass, rootStyle, controlAttrs } = useForwardedAttrs();

const shape = computed(() => (props.display.startsWith("circle") ? "circle" : "square"));
const checkmark = computed(() => props.display.endsWith("-checkmark"));

function toggle(event: Event) {
  emit("change", (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <span class="sheet-checkbox" :class="[`sheet-checkbox--${shape}`, { 'sheet-checkbox--checkmark': checkmark }, rootClass]" :style="rootStyle">
    <input v-bind="controlAttrs" type="checkbox" class="sheet-checkbox__input" :checked="checked" :disabled="disabled" @change="toggle" />
    <IconCheck v-if="checkmark" class="sheet-checkbox__checkmark" aria-hidden="true" />
  </span>
</template>

<style lang="scss" scoped>
// The checkbox of the sheet – used by checkbox elements and inline checkboxes in textareas. Its size comes from
// `--sheet-checkbox-size`; corners, the inner ring and the checkmark scale with it. The input and the checkmark share
// one grid cell, so the checkmark is drawn on top of the box.
.sheet-checkbox {
  --size: var(--sheet-checkbox-size, 0.9em);

  display: inline-grid;
  place-items: center;
  width: var(--size);
  height: var(--size);

  > * {
    grid-area: 1 / 1;
  }
}

.sheet-checkbox__input {
  @include sheet-choice-input(calc(var(--size) * 0.075));
  width: 100%;
  height: 100%;
  border-radius: calc(var(--size) * 0.1);

  &:disabled {
    cursor: not-allowed;
  }
}

// A disabled checkbox (a derived value) is dimmed as a whole. Dimming only the input would paint it above the
// checkmark: an element with an opacity below 1 is painted after its non-positioned siblings.
.sheet-checkbox:has(.sheet-checkbox__input:disabled) {
  opacity: 0.6;
}

.sheet-checkbox--circle .sheet-checkbox__input {
  border-radius: 50%;

  &:checked {
    @include sheet-choice-dot(calc(var(--size) * 0.075));
  }
}

// With a checkmark, a checked box is filled completely and the checkmark is drawn in the paper color.
.sheet-checkbox--checkmark .sheet-checkbox__input:checked {
  background: var(--sheet-main, var(--sheet-primary));
  box-shadow: none;
}

.sheet-checkbox__checkmark {
  width: 70%;
  height: 70%;
  color: var(--sheet-paper);
  pointer-events: none;
  visibility: hidden;

  :deep(path) {
    stroke-width: 3;
  }
}

.sheet-checkbox__input:checked + .sheet-checkbox__checkmark {
  visibility: visible;
}
</style>
