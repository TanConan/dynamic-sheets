<script lang="ts" setup>
import { computed } from "vue";

import type { SelectionCaption } from "@/components/sheet/selection-caption";
import { gridAreaOf, resizeHandles, type Rect } from "@/model/layout";
import IconGroup from "~icons/lucide/group";

const props = defineProps<{
  rect: Rect;
  resizeFor?: string;
  dashed?: boolean;
  caption?: SelectionCaption;
}>();

const gridArea = computed(() => gridAreaOf(props.rect));
</script>

<template>
  <div class="selection-frame" :class="{ 'selection-frame--dashed': dashed }" :style="{ gridArea }" :data-resize-for="resizeFor" aria-hidden="true">
    <span v-if="caption" class="selection-frame__caption">
      <component :is="caption.icon" class="selection-frame__icon" />
      {{ caption.label }}
      <code v-if="caption.name" class="selection-frame__name">{{ caption.name }}</code>
      <span v-if="caption.group" class="selection-frame__group">
        <IconGroup class="selection-frame__icon" />
        {{ caption.group }}
      </span>
    </span>
    <template v-if="resizeFor !== undefined">
      <span
        v-for="handle in resizeHandles"
        :key="handle"
        class="selection-frame__handle"
        :class="`selection-frame__handle--${handle}`"
        :data-resize-handle="handle"
      />
    </template>
  </div>
</template>

<style lang="scss" scoped>
// Drawn above all elements, so overlapping elements never hide the selection or its handles.
.selection-frame {
  position: relative;
  z-index: 2147483646;
  outline: screen-px(2px) solid var(--color-primary);
  pointer-events: none;

  // The group around a single selected element of it.
  &--dashed {
    z-index: 2147483645;
    outline: screen-px(1.5px) dashed var(--color-primary);
  }
}

// The caption names the selected element. It sits above the top-left corner, clear of the corner handle, and keeps
// its size on screen at every zoom level. Its width depends only on its content (not on the element's width); only a
// very long name is truncated.
.selection-frame__caption {
  @include flex(row, flex-start, center, var(--space-2xs));
  position: absolute;
  top: 0;
  left: 0;
  width: max-content;
  max-width: min(20rem, 60vw);
  padding: 1px var(--space-xs);
  border-radius: var(--radius-sm);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-family: var(--font-family-base);
  font-size: var(--font-size-xs);
  font-style: normal;
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  text-align: start;
  white-space: nowrap;
  @include keep-screen-size(0 0, -2px, calc(-100% - 7px));
}

.selection-frame__icon {
  @include icon-size(0.75rem);
  flex-shrink: 0;
}

.selection-frame__name {
  @include truncate;
  font-family: var(--font-family-mono);
  font-weight: var(--font-weight-regular);
  opacity: 0.85;
}

// The group of a selected element, after a thin divider.
.selection-frame__group {
  @include flex(row, flex-start, center, var(--space-2xs));
  min-width: 0;
  margin-left: var(--space-2xs);
  padding-left: var(--space-xs);
  border-left: 1px solid color-mix(in oklch, currentColor 40%, transparent);
  font-weight: var(--font-weight-regular);
}

// Handles keep the same size on screen at every zoom level. Touch screens only get the bottom-right handle:
// eight finger-sized handles would cover small elements completely.
.selection-frame__handle {
  --handle-size: #{screen-px(9px)};

  position: absolute;
  width: var(--handle-size);
  height: var(--handle-size);
  border: screen-px(1.5px) solid var(--color-primary);
  border-radius: screen-px(2px);
  background: var(--color-neutral-0);
  translate: -50% -50%;
  pointer-events: auto;
  touch-action: none;

  @media (pointer: coarse) {
    --handle-size: #{screen-px(18px)};

    border-radius: 50%;

    &:not(.selection-frame__handle--se) {
      display: none;
    }

    &::after {
      content: "";
      position: absolute;
      inset: screen-px(-10px);
    }
  }

  &--n,
  &--s {
    left: 50%;
    cursor: ns-resize;
  }

  &--e,
  &--w {
    top: 50%;
    cursor: ew-resize;
  }

  &--n,
  &--ne,
  &--nw {
    top: 0;
  }

  &--s,
  &--se,
  &--sw {
    top: 100%;
  }

  &--w,
  &--nw,
  &--sw {
    left: 0;
  }

  &--e,
  &--ne,
  &--se {
    left: 100%;
  }

  &--nw,
  &--se {
    cursor: nwse-resize;
  }

  &--ne,
  &--sw {
    cursor: nesw-resize;
  }
}
</style>
