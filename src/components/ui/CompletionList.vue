<script lang="ts" setup>
import { nextTick, ref, useTemplateRef, watch, type Component } from "vue";

export interface CompletionListItem {
  id: string;
  label: string;
  detail?: string;
  description?: string;
  icon?: Component;
}

export interface CompletionAnchor {
  left: number;
  top: number;
  bottom: number;
  visible: { left: number; top: number; right: number; bottom: number };
}

const props = defineProps<{
  id: string;
  items: readonly CompletionListItem[];
  activeIndex: number;
  anchor: CompletionAnchor | undefined;
  label: string;
}>();

const emit = defineEmits<{
  select: [index: number];
}>();

const GAP = 4;
const TAP_TOLERANCE = 10;
const VIEWPORT_MARGIN = 8;
const PREFERRED_HEIGHT_IN_REM = 16;

const list = useTemplateRef("list");
const open = ref(false);
const position = ref({ left: 0, top: 0, maxHeight: 0 });

async function place() {
  const element = list.value;
  const container = element?.parentElement;
  const { anchor } = props;
  const anchorVisible = anchor !== undefined && anchor.bottom > anchor.visible.top && anchor.top < anchor.visible.bottom;
  open.value = anchorVisible && props.items.length > 0;
  if (!open.value || element === null || container === null || container === undefined || anchor === undefined) {
    return;
  }
  position.value = { ...position.value, maxHeight: 0 };
  await nextTick();

  const box = container.getBoundingClientRect();
  const scale = container.offsetWidth > 0 ? box.width / container.offsetWidth : 1;
  const preferredHeight = PREFERRED_HEIGHT_IN_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const height = Math.min(element.scrollHeight + element.offsetHeight - element.clientHeight, preferredHeight);
  const { visible } = anchor;
  const spaceBelow = visible.bottom - anchor.bottom - GAP - VIEWPORT_MARGIN;
  const spaceAbove = anchor.top - visible.top - GAP - VIEWPORT_MARGIN;
  const below = height <= spaceBelow || (height > spaceAbove && spaceBelow >= spaceAbove);
  const maxHeight = Math.min(height, below ? spaceBelow : spaceAbove);
  const width = element.offsetWidth;
  const left = Math.max(visible.left + VIEWPORT_MARGIN, Math.min(anchor.left, visible.right - width - VIEWPORT_MARGIN));
  const top = below ? anchor.bottom + GAP : anchor.top - GAP - maxHeight;

  position.value = { left: (left - box.left) / scale, top: (top - box.top) / scale, maxHeight };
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
  if (start !== undefined && touch !== undefined && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) <= TAP_TOLERANCE) {
    emit("select", index);
  }
}

function revealActiveItem() {
  list.value?.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block: "nearest", container: "nearest" } as ScrollIntoViewOptions);
}

watch(() => props.items, place, { flush: "post" });
watch(() => [props.items, props.activeIndex] as const, revealActiveItem, { flush: "post" });
</script>

<template>
  <ul
    v-show="open"
    :id="id"
    ref="list"
    role="listbox"
    class="completion-list"
    :aria-label="label"
    :style="{ left: `${position.left}px`, top: `${position.top}px`, maxHeight: position.maxHeight > 0 ? `${position.maxHeight}px` : undefined }"
  >
    <li
      v-for="(item, index) in items"
      :id="item.id"
      :key="item.id"
      role="option"
      class="completion-list__item"
      :aria-selected="index === activeIndex"
      @pointerdown.prevent
      @touchstart.passive="rememberTouch"
      @touchend="selectOnTap($event, index)"
      @click="emit('select', index)"
    >
      <component :is="item.icon" v-if="item.icon" class="completion-list__icon" aria-hidden="true" />
      <span class="completion-list__label">{{ item.label }}</span>
      <span v-if="item.detail" class="completion-list__detail">{{ item.detail }}</span>
      <span v-if="item.description" class="completion-list__description">{{ item.description }}</span>
    </li>
  </ul>
</template>

<style lang="scss" scoped>
// Placed next to the caret, inside the area where the field is visible (so it never covers the app header or a dialog
// header), when it opens and while typing. It is positioned inside its parent – the field it belongs to – instead of
// the top layer: popovers positioned from script lag behind native scrolling, this list moves with the content.
// Inside the sheet it is scaled back to keep its size on screen at every zoom level.
.completion-list {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  min-width: 14rem;
  max-width: min(26rem, calc(100vw - 1rem));
  max-height: 16rem;
  margin: 0;
  padding: var(--space-2xs);
  overflow-y: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
  font-family: var(--font-family-base);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-base);
  text-align: start;
  white-space: nowrap;
  transform-origin: 0 0;
  scale: calc(1 / var(--sheet-zoom, 1));
}

.completion-list__item {
  @include flex(row, flex-start, center, var(--space-xs));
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

.completion-list__icon {
  @include icon-size(var(--icon-size-sm));
  color: var(--color-primary);
}

.completion-list__label {
  font-family: var(--font-family-mono);
}

.completion-list__detail {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-xs);
}

.completion-list__description {
  flex-shrink: 0;
  margin-inline-start: auto;
  padding-inline-start: var(--space-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
