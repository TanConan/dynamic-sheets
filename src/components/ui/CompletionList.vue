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
  visibleTop: number;
  visibleBottom: number;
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
const VIEWPORT_MARGIN = 8;
const PREFERRED_HEIGHT_IN_REM = 16;

const list = useTemplateRef("list");
const position = ref({ left: 0, top: 0, maxHeight: 0 });

async function place() {
  const element = list.value;
  const { anchor } = props;
  if (element === null) {
    return;
  }
  const anchorVisible = anchor !== undefined && anchor.bottom > anchor.visibleTop && anchor.top < anchor.visibleBottom;
  if (anchor === undefined || !anchorVisible || props.items.length === 0) {
    if (element.matches(":popover-open")) {
      element.hidePopover();
    }
    return;
  }
  if (!element.matches(":popover-open")) {
    element.showPopover();
    await nextTick();
  }

  const preferredHeight = PREFERRED_HEIGHT_IN_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const height = Math.min(element.scrollHeight + element.offsetHeight - element.clientHeight, preferredHeight);
  const spaceBelow = anchor.visibleBottom - anchor.bottom - GAP - VIEWPORT_MARGIN;
  const spaceAbove = anchor.top - anchor.visibleTop - GAP - VIEWPORT_MARGIN;
  const below = height <= spaceBelow || (height > spaceAbove && spaceBelow >= spaceAbove);
  const maxHeight = Math.min(height, below ? spaceBelow : spaceAbove);
  const width = element.getBoundingClientRect().width;

  position.value = {
    left: Math.max(VIEWPORT_MARGIN, Math.min(anchor.left, innerWidth - width - VIEWPORT_MARGIN)),
    top: below ? anchor.bottom + GAP : anchor.top - GAP - maxHeight,
    maxHeight,
  };
}

function revealActiveItem() {
  list.value?.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block: "nearest", container: "nearest" } as ScrollIntoViewOptions);
}

watch(() => [props.anchor, props.items] as const, place, { flush: "post" });
watch(() => [props.items, props.activeIndex] as const, revealActiveItem, { flush: "post" });
</script>

<template>
  <ul
    :id="id"
    ref="list"
    popover="manual"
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
// Positioned with fixed coordinates next to the caret, inside the area where the field is visible (so it never
// covers the app header or a dialog header). It lives in the top layer and keeps its size at every sheet zoom level.
.completion-list {
  position: fixed;
  inset: auto;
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
  zoom: calc(1 / var(--sheet-zoom, 1));

  &:popover-open {
    display: flex;
    flex-direction: column;
  }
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
