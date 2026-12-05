<script lang="ts" setup generic="Value extends string">
import { useResizeObserver } from "@vueuse/core";
import { computed, ref, useId, useTemplateRef, watch } from "vue";

import type { Breakpoint, ChoiceOption } from "@/components/ui/types";

const props = defineProps<{
  label: string;
  options: readonly ChoiceOption<Value>[];
  iconOnly?: boolean;
  labelsFrom?: Breakpoint;
}>();

const model = defineModel<Value>({ required: true });

const name = useId();
const root = useTemplateRef("root");
const group = useTemplateRef("group");

const labeledWidth = ref<number>();
const tooNarrow = ref(false);
const compact = computed(() => props.iconOnly || tooNarrow.value);

function fitToAvailableWidth() {
  if (props.labelsFrom !== undefined) {
    return;
  }
  const available = root.value?.clientWidth;
  tooNarrow.value = labeledWidth.value !== undefined && available !== undefined && available < labeledWidth.value;
}

function measureLabeledWidth() {
  if (props.labelsFrom === undefined && !compact.value && group.value !== null && group.value.offsetWidth > 0) {
    labeledWidth.value = group.value.offsetWidth;
    fitToAvailableWidth();
  }
}

useResizeObserver(root, fitToAvailableWidth);
useResizeObserver(group, measureLabeledWidth);
watch(
  () => props.options.map((option) => option.label).join("\n"),
  () => {
    tooNarrow.value = false;
  },
);
</script>

<template>
  <div
    ref="root"
    class="segmented-control"
    :class="labelsFrom && `segmented-control--labels-from-${labelsFrom}`"
    :style="{ width: labeledWidth === undefined || iconOnly || labelsFrom ? undefined : `${labeledWidth}px` }"
  >
    <fieldset ref="group" class="segmented-control__group">
      <legend class="segmented-control__legend">{{ label }}</legend>
      <label
        v-for="option in options"
        :key="option.value"
        class="segmented-control__option"
        :class="option.tone && `segmented-control__option--${option.tone}`"
        :title="compact || labelsFrom ? option.label : undefined"
      >
        <input v-model="model" class="segmented-control__input" type="radio" :name="name" :value="option.value" :disabled="option.disabled" />
        <component :is="option.icon" v-if="option.icon" class="segmented-control__icon" aria-hidden="true" />
        <span :class="{ 'segmented-control__text--hidden': compact && option.icon, 'segmented-control__text--responsive': labelsFrom && option.icon }">
          {{ option.label }}
        </span>
      </label>
    </fieldset>
  </div>
</template>

<style lang="scss" scoped>
// The control keeps the width it needs with its labels (but never more than there is room for). When the room is
// narrower, it shows only the icons, the labels stay available as tooltips and for screen readers. With `labelsFrom` the
// labels are shown from that breakpoint on instead, so the control does not switch back and forth when the room around
// it changes.
.segmented-control {
  width: fit-content;
  min-width: 0;
  max-width: 100%;
}

.segmented-control__group {
  @include flex(row, flex-start, stretch, 2px);
  width: fit-content;
  min-inline-size: 0;
  padding: 3px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-background);
}

.segmented-control__legend {
  @include visually-hidden;
}

.segmented-control__option {
  @include flex(row, center, center, var(--space-xs));
  min-height: calc(var(--control-height) - 8px);
  padding: 0 var(--space-sm);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    color var(--duration-fast) var(--easing-standard);

  &:hover {
    color: var(--color-text);
  }

  &:has(:checked) {
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-sm);
  }

  &:has(:focus-visible) {
    @include focus-ring(1px);
  }

  &--danger,
  &--danger:hover,
  &--danger:has(:checked) {
    color: var(--color-danger);
  }

  // Unavailable options stay in place (greyed out), so controls with the same options always have the same width.
  &:has(:disabled) {
    opacity: 0.45;
    cursor: not-allowed;

    &:hover {
      color: var(--color-text-muted);
    }
  }
}

.segmented-control__input {
  @include visually-hidden;
}

.segmented-control__icon {
  @include icon-size(var(--icon-size-sm));
}

.segmented-control__text--hidden {
  @include visually-hidden;
}

@each $breakpoint, $width in $breakpoints {
  .segmented-control--labels-from-#{$breakpoint} .segmented-control__text--responsive {
    @include visually-hidden;

    @include respond-to($breakpoint) {
      position: static;
      width: auto;
      height: auto;
      overflow: visible;
      clip-path: none;
    }
  }
}
</style>
