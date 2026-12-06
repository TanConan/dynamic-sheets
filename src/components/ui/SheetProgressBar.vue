<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";

import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import type { Orientation } from "@/model/elements";
import { rangeFraction, rangeValueAt, type NumberRangeValues } from "@/model/number-options";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    value: number;
    range: NumberRangeValues;
    segments?: number;
    orientation?: Orientation;
    label?: string;
    readonly?: boolean;
  }>(),
  { segments: 0, orientation: "horizontal", label: undefined, readonly: false },
);

const emit = defineEmits<{
  preview: [value: number];
  change: [value: number];
  cancel: [];
}>();

const { rootClass, rootStyle, controlAttrs } = useForwardedAttrs();
const input = useTemplateRef("input");

interface Drag {
  pointerId: number;
  start: number;
  previewed?: number;
}

let drag: Drag | undefined;

const segmentSize = computed(() => {
  const { segments, range } = props;
  const width = range.max - range.min;
  return segments > 0 && width > 0 ? `${(segments / width) * 100}%` : undefined;
});

const barStyle = computed(() => ({
  "--sheet-progress-fill": rangeFraction(props.value, props.range),
  ...(segmentSize.value === undefined ? {} : { "--sheet-progress-segment": segmentSize.value }),
}));

function valueAt(event: PointerEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const fraction = props.orientation === "vertical" ? (rect.bottom - event.clientY) / rect.height : (event.clientX - rect.left) / rect.width;
  return rangeValueAt(fraction, props.range);
}

function preview(value: number) {
  if (drag !== undefined && value !== (drag.previewed ?? drag.start)) {
    drag.previewed = value;
    emit("preview", value);
  }
}

function press(event: PointerEvent) {
  if (event.button !== 0 || drag !== undefined || props.readonly) {
    return;
  }
  event.preventDefault();
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag = { pointerId: event.pointerId, start: props.value };
  if (event.pointerType !== "touch") {
    preview(valueAt(event));
  }
}

function move(event: PointerEvent) {
  if (drag?.pointerId === event.pointerId) {
    preview(valueAt(event));
  }
}

function release(event: PointerEvent) {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }
  const value = valueAt(event);
  const changed = drag.previewed !== undefined || value !== drag.start;
  drag = undefined;
  if (changed) {
    emit("change", value);
  }
}

function cancel(event: PointerEvent) {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }
  const previewed = drag.previewed !== undefined;
  drag = undefined;
  if (previewed) {
    emit("cancel");
  }
}

function focusInput() {
  input.value?.focus({ preventScroll: true });
}

function changeByKeyboard(event: Event) {
  const value = (event.target as HTMLInputElement).valueAsNumber;
  if (!Number.isNaN(value)) {
    emit("change", value);
  }
}
</script>

<template>
  <span
    class="sheet-progress-bar"
    :class="[`sheet-progress-bar--${orientation}`, rootClass, { 'sheet-progress-bar--readonly': readonly }]"
    :style="[rootStyle, barStyle]"
    data-control
    @pointerdown="press"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
    @click="focusInput"
  >
    <span class="sheet-progress-bar__fill" />
    <span v-if="segmentSize" class="sheet-progress-bar__segments" />
    <input
      ref="input"
      v-bind="controlAttrs"
      class="sheet-progress-bar__input"
      type="range"
      :value="value"
      :min="range.min"
      :max="range.max"
      :step="range.step"
      :aria-label="label"
      :aria-orientation="orientation"
      :disabled="readonly"
      @change="changeByKeyboard"
    />
  </span>
</template>

<style lang="scss" scoped>
// The progress bar of the sheet – used by number elements and inline numbers shown as `progress`; the parent sets its
// size. It fills `--sheet-progress-fill` (0…1) of its length in the primary color, from the start or from the bottom.
// Pointer input is handled here on every platform: iOS Safari neither jumps to a tapped position of a native range nor
// drags it without a thumb. The native range input is invisible and takes no pointer events; it stays for the focus,
// the keyboard and assistive technology. A click on the bar focuses it – which also makes Chrome treat the bar as a tap
// target, so its touch adjustment does not move taps on the bar to the −/+ buttons next to it. The axis of the bar
// decides between dragging and scrolling on touch.
.sheet-progress-bar {
  position: relative;
  display: inline-block;
  overflow: clip;
  border-radius: 1mm;
  background: color-mix(in oklch, var(--sheet-main, var(--sheet-primary)) 15%, var(--sheet-paper));
  cursor: pointer;
  touch-action: pan-y;

  // The frame is drawn above the fill, which would otherwise cover the inset shadow.
  &::after {
    content: "";
    position: absolute;
    inset: 0;
    @include sheet-control-frame;
    pointer-events: none;
  }
}

.sheet-progress-bar--vertical {
  touch-action: pan-x;
}

// A read-only bar (a number rendered with `display: "progress"`) only shows its value.
.sheet-progress-bar--readonly {
  cursor: default;
  touch-action: auto;
}

.sheet-progress-bar__fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: calc(var(--sheet-progress-fill) * 100%);
  background: var(--sheet-main, var(--sheet-primary));

  .sheet-progress-bar--vertical & {
    inset: auto 0 0;
    width: auto;
    height: calc(var(--sheet-progress-fill) * 100%);
  }
}

// Dividing lines in the paper color every `--sheet-progress-segment` of the length, at least one pixel on screen.
.sheet-progress-bar__segments {
  --line: max(var(--sheet-frame-width), #{screen-px(1px)});

  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    to right,
    transparent 0 calc(var(--sheet-progress-segment) - var(--line)),
    var(--sheet-paper) 0 var(--sheet-progress-segment)
  );

  .sheet-progress-bar--vertical & {
    background: repeating-linear-gradient(
      to top,
      transparent 0 calc(var(--sheet-progress-segment) - var(--line)),
      var(--sheet-paper) 0 var(--sheet-progress-segment)
    );
  }
}

.sheet-progress-bar__input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}
</style>
