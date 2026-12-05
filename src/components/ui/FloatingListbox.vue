<script lang="ts" setup generic="Item extends { id: string }">
import { nextTick, ref, useTemplateRef, watch } from "vue";

import { isWithinTapTolerance } from "@/composables/use-tap";

export interface FloatingAnchor {
  left: number;
  top: number;
  bottom: number;
  width?: number;
}

const props = withDefaults(
  defineProps<{
    id: string;
    items: readonly Item[];
    activeIndex: number;
    anchor: FloatingAnchor | undefined;
    label: string;
    size?: "sm" | "md" | "lg";
  }>(),
  { size: "sm" },
);

const emit = defineEmits<{
  select: [index: number];
}>();

defineSlots<{
  item(props: { item: Item; index: number }): unknown;
}>();

const GAP = 4;
const VIEWPORT_MARGIN = 8;
const CLIPPING_OVERFLOW = /auto|scroll|hidden|clip/;

const list = useTemplateRef("list");
const open = ref(false);
const position = ref<{ left: number; top: number; maxHeight?: number; minWidth?: number }>({ left: 0, top: 0 });

async function place() {
  const { anchor } = props;
  const wasOpen = open.value;
  open.value = anchor !== undefined && props.items.length > 0;
  if (!open.value || anchor === undefined) {
    return;
  }
  position.value = { left: 0, top: 0, minWidth: anchor.width };
  await nextTick();
  const element = list.value;
  if (element === null) {
    return;
  }

  const origin = element.getBoundingClientRect();
  const zoom = Number.parseFloat(getComputedStyle(element).getPropertyValue("--sheet-zoom")) || 1;
  const visible = visibleArea(element.offsetParent ?? element.parentElement);
  if (anchor.bottom <= visible.top || anchor.top >= visible.bottom) {
    open.value = false;
    return;
  }

  const height = element.offsetHeight;
  const spaceBelow = visible.bottom - anchor.bottom - GAP - VIEWPORT_MARGIN;
  const spaceAbove = anchor.top - visible.top - GAP - VIEWPORT_MARGIN;
  const below = height <= spaceBelow || (height > spaceAbove && spaceBelow >= spaceAbove);
  const maxHeight = Math.min(height, below ? spaceBelow : spaceAbove);
  const left = Math.max(visible.left + VIEWPORT_MARGIN, Math.min(anchor.left, visible.right - element.offsetWidth - VIEWPORT_MARGIN));
  const top = below ? anchor.bottom + GAP : anchor.top - GAP - maxHeight;

  position.value = { left: (left - origin.left) / zoom, top: (top - origin.top) / zoom, maxHeight, minWidth: anchor.width };
  await nextTick();
  revealActiveItem(wasOpen ? "nearest" : "center");
}

function visibleArea(container: Element | null) {
  const area = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  for (let ancestor = container; ancestor !== null; ancestor = ancestor.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(ancestor);
    if (CLIPPING_OVERFLOW.test(overflowX) || CLIPPING_OVERFLOW.test(overflowY)) {
      const rect = ancestor.getBoundingClientRect();
      area.left = Math.max(area.left, rect.left);
      area.top = Math.max(area.top, rect.top);
      area.right = Math.min(area.right, rect.right);
      area.bottom = Math.min(area.bottom, rect.bottom);
    }
  }
  return area;
}

function revealActiveItem(block: ScrollLogicalPosition = "nearest") {
  list.value?.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block, container: "nearest" } as ScrollIntoViewOptions);
}

let touchStart: { x: number; y: number } | undefined;

function rememberTouch(event: TouchEvent) {
  const [touch] = event.touches;
  touchStart = event.touches.length === 1 && touch !== undefined ? { x: touch.clientX, y: touch.clientY } : undefined;
}

function selectOnTap(event: TouchEvent, index: number) {
  const start = touchStart;
  const [touch] = event.changedTouches;
  touchStart = undefined;
  if (event.cancelable) {
    event.preventDefault();
  }
  if (start !== undefined && touch !== undefined && isWithinTapTolerance(start, { x: touch.clientX, y: touch.clientY })) {
    emit("select", index);
  }
}

watch(() => [props.items, props.anchor] as const, place, { flush: "post" });
watch(
  () => props.activeIndex,
  () => revealActiveItem(),
  { flush: "post" },
);
</script>

<template>
  <ul
    v-show="open"
    :id="id"
    ref="list"
    role="listbox"
    class="floating-listbox"
    :class="`floating-listbox--${size}`"
    :data-overlay="open ? '' : undefined"
    :aria-label="label"
    :style="{
      left: `${position.left}px`,
      top: `${position.top}px`,
      maxHeight: position.maxHeight === undefined ? undefined : `${position.maxHeight}px`,
      minWidth: position.minWidth === undefined ? undefined : `${position.minWidth}px`,
    }"
  >
    <li
      v-for="(item, index) in items"
      :id="item.id"
      :key="item.id"
      role="option"
      class="floating-listbox__item"
      :aria-selected="index === activeIndex"
      @pointerdown.prevent
      @touchstart.passive="rememberTouch"
      @touchend="selectOnTap($event, index)"
      @click.stop.prevent="emit('select', index)"
    >
      <slot name="item" :item="item" :index="index" />
    </li>
  </ul>
</template>

<style lang="scss" scoped>
// A listbox that floats next to an anchor (the caret, a dropdown button) inside the area where its container is
// visible, so it never covers the app header or a dialog header. It is positioned inside its containing block – the
// field it belongs to – instead of the top layer: top-layer UI lags behind native scrolling on iOS, this list moves
// with the content. Inside the sheet it is scaled back to keep its size on screen at every zoom level.
.floating-listbox {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  max-width: min(26rem, calc(100vw - 1rem));
  max-height: min(60dvh, 20rem);
  margin: 0;
  @include floating-surface;
  overflow-y: auto;
  font-family: var(--font-family-base);
  font-size: var(--font-size-sm);
  font-style: normal;
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-base);
  text-align: start;
  white-space: nowrap;
  @include keep-screen-size(0 0);
}

.floating-listbox__item {
  @include flex(row, flex-start, center, var(--space-xs));
  flex-shrink: 0;
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:hover {
    background: var(--color-surface-hover);
  }

  &[aria-selected="true"] {
    background: var(--color-primary-subtle);
  }
}

// Sizes: `sm` is compact (the completion list), `md` has rows as high as a dialog control (dropdown fields), `lg` has
// the app's base text with roomy rows (dropdowns on the sheet, easy to hit with a finger).
.floating-listbox--md .floating-listbox__item {
  gap: var(--space-sm);
  min-height: var(--control-height);
  padding: 0 var(--space-sm);
}

.floating-listbox--lg {
  font-size: var(--font-size-md);

  .floating-listbox__item {
    min-height: 0;
    padding: var(--space-xs) var(--space-sm);
  }
}
</style>
