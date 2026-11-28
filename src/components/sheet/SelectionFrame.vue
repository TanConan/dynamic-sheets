<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import { isNamedElement, type SheetElement } from "@/model/elements";
import { resizeHandles, type Rect } from "@/model/layout";

const props = defineProps<{
  element: SheetElement;
  rect: Rect;
  resizable: boolean;
  captioned: boolean;
}>();

const { t } = useI18n();

const name = computed(() => (isNamedElement(props.element) ? props.element.name : ""));

const gridArea = computed(() => `${props.rect.y + 1} / ${props.rect.x + 1} / span ${props.rect.h} / span ${props.rect.w}`);
</script>

<template>
  <div class="selection-frame" :style="{ gridArea }" :data-resize-for="element.id" aria-hidden="true">
    <span v-if="captioned" class="selection-frame__caption">
      <component :is="elementIcons[element.type]" class="selection-frame__icon" />
      {{ t(`elements.types.${element.type}`) }}
      <code v-if="name !== ''" class="selection-frame__name">{{ name }}</code>
    </span>
    <template v-if="resizable">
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
  outline: calc(2px / var(--sheet-zoom, 1)) solid var(--color-primary);
  pointer-events: none;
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
  translate: -2px calc(-100% - 7px);
  zoom: calc(1 / var(--sheet-zoom, 1));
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

// Handles keep the same size on screen at every zoom level. Touch screens only get the bottom-right handle:
// eight finger-sized handles would cover small elements completely.
.selection-frame__handle {
  --handle-size: calc(9px / var(--sheet-zoom, 1));

  position: absolute;
  width: var(--handle-size);
  height: var(--handle-size);
  border: calc(1.5px / var(--sheet-zoom, 1)) solid var(--color-primary);
  border-radius: calc(2px / var(--sheet-zoom, 1));
  background: var(--color-neutral-0);
  translate: -50% -50%;
  pointer-events: auto;
  touch-action: none;

  @media (pointer: coarse) {
    --handle-size: calc(18px / var(--sheet-zoom, 1));

    border-radius: 50%;

    &:not(.selection-frame__handle--se) {
      display: none;
    }

    &::after {
      content: "";
      position: absolute;
      inset: calc(-10px / var(--sheet-zoom, 1));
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
