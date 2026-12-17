<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { gridAreaOf } from "@/model/layout";
import type { ShapeElement } from "@/model/elements";
import { HALF_CELLS, MIN_LINE_POINTS, segmentMidpoint } from "@/model/shapes";
import { useDesignStore } from "@/stores/design-store";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  element: ShapeElement;
}>();

const LARGE_STEP = 2;

const { t } = useI18n();
const design = useDesignStore();

const line = computed(() => design.lineOf(props.element));
const dragging = computed(() => design.gesture !== null);

function positionOf(x: number, y: number) {
  const { w, h } = line.value.rect;
  return { left: `${(x / (w * HALF_CELLS)) * 100}%`, top: `${(y / (h * HALF_CELLS)) * 100}%` };
}

const points = computed(() => line.value.points.map(([x, y], index) => ({ index, style: positionOf(x, y) })));

const inserts = computed(() => {
  const shown = line.value.points;
  const segments = props.element.closed ? shown.length : shown.length - 1;
  return Array.from({ length: Math.max(0, segments) }, (_, index) => {
    const start = shown[index];
    const end = shown[(index + 1) % shown.length];
    if (start === undefined || end === undefined) {
      return undefined;
    }
    const middle = segmentMidpoint(start, end);
    return { index: index + 1, before: index + 1, after: ((index + 1) % shown.length) + 1, style: positionOf(middle.x, middle.y) };
  }).filter((insert) => insert !== undefined);
});

const ARROW_DELTAS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function handleKey(event: KeyboardEvent, index: number) {
  const delta = ARROW_DELTAS[event.key];
  if (delta !== undefined) {
    event.preventDefault();
    const step = event.shiftKey ? LARGE_STEP * HALF_CELLS : 1;
    design.moveLinePoint(props.element.id, index, { x: delta.x * step, y: delta.y * step });
  } else if ((event.key === "Delete" || event.key === "Backspace") && props.element.points.length > MIN_LINE_POINTS) {
    event.preventDefault();
    design.removeLinePoint(props.element.id, index);
  }
}
</script>

<template>
  <div
    class="line-point-handles"
    :class="{ 'line-point-handles--dragging': dragging }"
    :style="{ gridArea: gridAreaOf(line.rect) }"
    :data-line-for="element.id"
  >
    <span
      v-for="insert in inserts"
      :key="`insert-${insert.index}`"
      class="line-point-handles__insert"
      :style="insert.style"
      :data-line-insert="insert.index"
      :title="t('design.insertPoint', { before: insert.before, after: insert.after })"
      aria-hidden="true"
    >
      <IconPlus />
    </span>
    <span
      v-for="point in points"
      :key="`point-${point.index}`"
      class="line-point-handles__point"
      :style="point.style"
      :data-line-point="point.index"
      tabindex="0"
      role="button"
      :aria-label="t('design.linePoint', { number: point.index + 1 })"
      @keydown="handleKey($event, point.index)"
    />
  </div>
</template>

<style lang="scss" scoped>
// The points of the selected line, drawn above all elements like the selection frame. Each keeps its size on screen;
// touch screens get finger-sized handles. Between two points, a smaller + adds a point when dragged.
.line-point-handles {
  position: relative;
  z-index: 2147483647;
  pointer-events: none;
}

.line-point-handles__point,
.line-point-handles__insert {
  position: absolute;
  translate: -50% -50%;
  pointer-events: auto;
  touch-action: none;
  cursor: move;

  &::after {
    content: "";
    position: absolute;
    inset: screen-px(-6px);
  }

  @media (pointer: coarse) {
    &::after {
      inset: screen-px(-12px);
    }
  }
}

.line-point-handles__point {
  --handle-size: #{screen-px(10px)};

  width: var(--handle-size);
  height: var(--handle-size);
  border: screen-px(1.5px) solid var(--color-primary);
  border-radius: 50%;
  background: var(--color-neutral-0);

  @media (pointer: coarse) {
    --handle-size: #{screen-px(18px)};
  }

  &:focus-visible {
    outline: screen-px(2px) solid var(--color-focus-ring);
    outline-offset: screen-px(2px);
  }
}

.line-point-handles__insert {
  @include flex(row, center, center);
  --handle-size: #{screen-px(12px)};

  width: var(--handle-size);
  height: var(--handle-size);
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-on-primary);
  cursor: copy;

  svg {
    width: 80%;
    height: 80%;
  }

  @media (pointer: coarse) {
    --handle-size: #{screen-px(16px)};
  }
}

// While a point is dragged, the + handles would jump around under the pointer.
.line-point-handles--dragging .line-point-handles__insert {
  display: none;
}
</style>
