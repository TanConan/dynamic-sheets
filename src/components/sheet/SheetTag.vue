<script lang="ts" setup>
import { useEventListener } from "@vueuse/core";
import { computed, ref, useId, useTemplateRef } from "vue";

import RenderedValue from "@/components/sheet/RenderedValue.vue";
import { useTagTooltips } from "@/components/sheet/tag-tooltips";
import { placeInArea, viewportArea } from "@/components/ui/floating-position";
import type { StringPart } from "@/script";

const props = defineProps<{
  tooltip?: readonly StringPart[];
}>();

const popoverId = useId();
const trigger = useTemplateRef("trigger");
const popover = useTemplateRef("popover");
const tooltipsShown = useTagTooltips();
const hasTooltip = computed(() => props.tooltip !== undefined && tooltipsShown);
const open = ref(false);
const position = ref({ left: 0, top: 0 });
let openOnPress = false;

function rememberState() {
  openOnPress = open.value;
}

function toggle() {
  if (openOnPress) {
    openOnPress = false;
    popover.value?.hidePopover();
    return;
  }
  popover.value?.showPopover();
  place();
}

function place() {
  const anchor = trigger.value?.getBoundingClientRect();
  const element = popover.value;
  if (anchor === undefined || element === null) {
    return;
  }
  const placed = placeInArea({ width: element.offsetWidth, height: element.offsetHeight }, anchor, viewportArea(), "below");
  position.value = placed === undefined ? { left: anchor.left, top: anchor.bottom } : { left: placed.left, top: placed.top };
}

useEventListener(
  window,
  "scroll",
  () => {
    if (open.value) {
      popover.value?.hidePopover();
    }
  },
  { capture: true, passive: true },
);
</script>

<template>
  <span
    v-if="hasTooltip"
    ref="trigger"
    class="sheet-tag sheet-tag--tooltip"
    role="button"
    tabindex="0"
    data-control
    :aria-expanded="open"
    :aria-controls="popoverId"
    @pointerdown="rememberState"
    @click.stop.prevent="toggle"
    @keydown.enter.space.prevent="
      rememberState();
      toggle();
    "
  >
    <slot />
    <span
      :id="popoverId"
      ref="popover"
      popover
      class="sheet-tag__tooltip"
      :style="{ left: `${position.left}px`, top: `${position.top}px` }"
      @toggle="open = $event.newState === 'open'"
      @click.stop.prevent
    >
      <RenderedValue :parts="tooltip ?? []" blocks />
    </span>
  </span>
  <span v-else class="sheet-tag"><slot /></span>
</template>

<style lang="scss" scoped>
// A value shown as a tag: a small pill in the fill color with its text in the foreground color (by default paper or
// ink, whichever contrasts more with the fill). Like code in running text it has `line-height: 0`, so its smaller font
// never shifts the line box around the baseline; the background still covers the glyphs. The marker of the text around
// it does not continue inside.
.sheet-tag {
  --sheet-marker: initial;

  padding: 0 0.35em;
  border-radius: 0.3em;
  background: $sheet-fill;
  color: $sheet-on-fill;
  font-size: 0.85em;
  font-weight: 600;
  line-height: 0;
  white-space: nowrap;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

// A tag with a tooltip opens it on a tap or click, like the field markers of the dialogs; it gets lighter on hover and
// while its tooltip is open.
.sheet-tag--tooltip {
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background var(--duration-fast) var(--easing-standard);

  &:hover,
  &:has(> :popover-open) {
    background: oklch(from #{$sheet-fill} calc(l + 0.1) c h);
  }

  &:focus-visible {
    @include focus-ring(1px);
  }
}

// The tooltip lives in the top layer, outside the zoomed page, so it keeps its size on screen. It is placed below the
// tag (above when there is no room) and closes when anything scrolls. Its content is rendered like sheet text in the
// colors of the sheet, but nothing of the tag's own look is inherited.
.sheet-tag__tooltip {
  --sheet-zoom: 1;
  --sheet-foreground: initial;
  --sheet-fill: initial;
  --sheet-on-fill: var(--sheet-on-color-primary);
  --sheet-marker: initial;

  @include popover-surface;
  position: fixed;
  max-width: min(18rem, calc(100vw - 2 * var(--space-md)));
  padding: var(--space-sm) var(--space-md);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  white-space: pre-wrap;
  cursor: auto;

  &:popover-open {
    display: block;
  }
}
</style>
