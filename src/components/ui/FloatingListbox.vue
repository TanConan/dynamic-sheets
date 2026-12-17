<script lang="ts" setup generic="Item extends { id: string }">
import { nextTick, ref, useTemplateRef, watch } from "vue";

import { floatingPosition, type FloatingAnchor } from "@/components/ui/floating-position";
import { useFocuslessTap } from "@/composables/use-focusless-tap";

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

const list = useTemplateRef("list");
const open = ref(false);
const position = ref<{ left: number; top: number; maxWidth?: number; maxHeight?: number; minWidth?: number }>({ left: 0, top: 0 });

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

  const placed = floatingPosition(element, anchor, "below");
  if (placed === undefined) {
    open.value = false;
    return;
  }
  position.value = { ...placed, minWidth: anchor.width };
  await nextTick();
  revealActiveItem(wasOpen ? "nearest" : "center");
}

function revealActiveItem(block: ScrollLogicalPosition = "nearest") {
  list.value?.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block, container: "nearest" } as ScrollIntoViewOptions);
}

const { rememberTouch, isTap } = useFocuslessTap();

function selectOnTap(event: TouchEvent, index: number) {
  if (isTap(event)) {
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
      maxWidth: position.maxWidth === undefined ? undefined : `${position.maxWidth}px`,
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
// with the content. Inside the sheet it is scaled back to keep its size on screen at every zoom level. It only ever
// scrolls up and down, never sideways.
.floating-listbox {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  max-width: min(26rem, calc(100vw - 1rem));
  max-height: min(60dvh, 20rem);
  margin: 0;
  @include floating-surface;
  overflow: hidden auto;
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
