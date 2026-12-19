<script lang="ts" setup>
import { computed, useId } from "vue";

import {
  arrowAt,
  ellipsePath,
  polylinePath,
  rectFillPath,
  rectPath,
  strokeLayers,
  type Arrow,
  type Size,
  type StrokeLayer,
  type Vector,
} from "@/components/sheet/shape-geometry";
import type { ShapeDisplay } from "@/model/elements";
import { BORDER_SIDES, type BorderSide, type BorderStyle } from "@/script";

const props = withDefaults(
  defineProps<{
    kind: ShapeDisplay;
    width: number;
    height: number;
    strokeWidth: number;
    strokeStyle: BorderStyle;
    strokeColor: string;
    radius?: number;
    sides?: readonly BorderSide[];
    fill?: string;
    points?: readonly Vector[];
    closed?: boolean;
    arrowStart?: boolean;
    arrowEnd?: boolean;
    interactive?: boolean;
  }>(),
  { radius: 0, sides: () => BORDER_SIDES, fill: undefined, points: () => [], closed: false, arrowStart: false, arrowEnd: false, interactive: false },
);

const maskId = useId();

const size = computed((): Size => ({ width: props.width, height: props.height }));
const isLine = computed(() => props.kind === "line");
const hasStroke = computed(() => props.strokeWidth > 0);
const opensLine = computed(() => isLine.value && !props.closed);

const arrows = computed((): { start?: Arrow; end?: Arrow } => {
  const { points } = props;
  const first = points[0];
  const second = points[1];
  const last = points.at(-1);
  const beforeLast = points.at(-2);
  if (!opensLine.value || !hasStroke.value || first === undefined || second === undefined || last === undefined || beforeLast === undefined) {
    return {};
  }
  return {
    ...(props.arrowStart ? { start: arrowAt(first, second, props.strokeWidth) } : {}),
    ...(props.arrowEnd ? { end: arrowAt(last, beforeLast, props.strokeWidth) } : {}),
  };
});

const linePoints = computed((): readonly Vector[] => {
  const { start, end } = arrows.value;
  if (start === undefined && end === undefined) {
    return props.points;
  }
  return props.points.map((point, index) =>
    index === 0 && start !== undefined ? start.base : index === props.points.length - 1 && end !== undefined ? end.base : point,
  );
});

const layers = computed((): StrokeLayer[] => {
  if (!hasStroke.value) {
    return [];
  }
  const layered = strokeLayers(props.strokeWidth, props.strokeStyle);
  return isLine.value && props.strokeStyle === "double" ? [{ inset: 0, width: props.strokeWidth }] : layered;
});

const lineGap = computed(() => (isLine.value && props.strokeStyle === "double" ? props.strokeWidth / 3 : undefined));

function pathFor(inset: number) {
  switch (props.kind) {
    case "rectangle":
      return rectPath(size.value, inset, props.radius, props.sides);
    case "ellipse":
      return ellipsePath(size.value, inset);
    case "line":
      return polylinePath(linePoints.value, props.closed, props.radius);
  }
}

const fillPath = computed(() => {
  if (props.fill === undefined || (isLine.value && !props.closed)) {
    return undefined;
  }
  if (isLine.value) {
    return polylinePath(props.points, true, props.radius);
  }
  return props.kind === "rectangle" ? rectFillPath(size.value, props.radius, props.sides) : pathFor(0);
});

const hitPath = computed(() => (isLine.value ? polylinePath(props.points, props.closed, props.radius) : pathFor(props.strokeWidth / 2)));
</script>

<template>
  <svg class="shape-outline" :class="{ 'shape-outline--interactive': interactive }" aria-hidden="true">
    <path v-if="fillPath !== undefined" class="shape-outline__fill" :d="fillPath" :fill="fill" />
    <mask v-if="lineGap !== undefined" :id="maskId" maskUnits="userSpaceOnUse" x="-100%" y="-100%" width="300%" height="300%">
      <path :d="pathFor(0)" fill="none" stroke="white" :stroke-width="strokeWidth" :stroke-linejoin="radius > 0 ? 'round' : 'miter'" />
      <path :d="pathFor(0)" fill="none" stroke="black" :stroke-width="lineGap" :stroke-linejoin="radius > 0 ? 'round' : 'miter'" />
    </mask>
    <path
      v-for="(layer, index) in layers"
      :key="index"
      :d="pathFor(layer.inset)"
      fill="none"
      :stroke="strokeColor"
      :stroke-width="layer.width"
      :stroke-dasharray="layer.dash"
      :stroke-linecap="layer.round ? 'round' : 'butt'"
      :stroke-linejoin="radius > 0 || layer.round ? 'round' : 'miter'"
      :mask="lineGap === undefined ? undefined : `url(#${maskId})`"
    />
    <path v-if="arrows.start" :d="arrows.start.head" :fill="strokeColor" />
    <path v-if="arrows.end" :d="arrows.end.head" :fill="strokeColor" />
    <path v-if="interactive" class="shape-outline__hit" :d="hitPath" :style="{ '--shape-stroke-width': `${strokeWidth}px` }" />
  </svg>
</template>

<style lang="scss" scoped>
// Draws a border (rectangle, ellipse or line) in CSS pixels of the sheet, inside its box: the stroke never reaches
// past the box, so it covers the edge of the content without moving it. A line runs through its points instead.
.shape-outline {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

// A shape can be grabbed on its drawn parts only: its stroke (with some tolerance on screen) and its fill.
.shape-outline__hit {
  fill: none;
  stroke: transparent;
  stroke-width: calc(var(--shape-stroke-width) + #{screen-px(10px)});
  stroke-linecap: round;
  stroke-linejoin: round;

  @media (pointer: coarse) {
    stroke-width: calc(var(--shape-stroke-width) + #{screen-px(24px)});
  }
}

.shape-outline--interactive {
  .shape-outline__hit {
    pointer-events: stroke;
  }

  .shape-outline__fill {
    pointer-events: fill;
  }
}
</style>
