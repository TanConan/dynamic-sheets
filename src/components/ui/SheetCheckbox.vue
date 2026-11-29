<script lang="ts" setup>
import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import IconCheck from "~icons/lucide/check";

defineOptions({ inheritAttrs: false });

withDefaults(
  defineProps<{
    checked: boolean;
    shape?: "square" | "circle";
    checkmark?: boolean;
    disabled?: boolean;
  }>(),
  { shape: "square", checkmark: true, disabled: false },
);

const emit = defineEmits<{
  change: [checked: boolean];
}>();

const { rootClass, rootStyle, controlAttrs } = useForwardedAttrs();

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
  vertical-align: middle;

  > * {
    grid-area: 1 / 1;
  }
}

.sheet-checkbox__input {
  width: 100%;
  height: 100%;
  margin: 0;
  appearance: none;
  border: 0.3mm solid var(--sheet-border);
  border-radius: calc(var(--size) * 0.1);
  background: var(--sheet-paper);
  cursor: pointer;

  &:checked {
    border-color: var(--sheet-primary);
    background: var(--sheet-primary);
    box-shadow: inset 0 0 0 calc(var(--size) * 0.075) var(--sheet-paper);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.sheet-checkbox--circle .sheet-checkbox__input {
  border-radius: 50%;
}

// With a checkmark, a checked box is filled completely and the checkmark is drawn in the paper color.
.sheet-checkbox--checkmark .sheet-checkbox__input:checked {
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
