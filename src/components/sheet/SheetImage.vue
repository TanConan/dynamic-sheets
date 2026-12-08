<script lang="ts" setup>
import { useResizeObserver } from "@vueuse/core";
import { computed, ref, useTemplateRef } from "vue";

import { DEFAULT_IMAGE_FIT, type ImageFit, type ImageSize } from "@/script/image-size";
import { useImageStore } from "@/stores/image-store";
import IconImageOff from "~icons/lucide/image-off";

const props = withDefaults(
  defineProps<{
    imageKey: string;
    size?: ImageSize;
    layout?: "inline" | "box";
    fit?: ImageFit;
  }>(),
  { size: undefined, layout: "inline", fit: undefined },
);

const OBJECT_FITS: Record<ImageFit, string> = { contain: "contain", cover: "cover", stretch: "fill" };

const images = useImageStore();
const root = useTemplateRef("root");
const height = ref(0);
const tall = ref(false);

const display = computed(() => images.displayOf(props.imageKey));
const url = computed(() => (display.value?.status === "ready" ? display.value.url : undefined));
const description = computed(() => images.descriptionOf(props.imageKey));
const isUnavailable = computed(() => display.value === undefined || display.value.status === "missing" || display.value.status === "broken");

const style = computed(() => ({
  "--sheet-image-fit": OBJECT_FITS[props.size?.fit ?? props.fit ?? DEFAULT_IMAGE_FIT],
  ...(props.size?.width === undefined ? {} : { "--sheet-image-width": `${props.size.width}em` }),
  ...(props.size?.height === undefined ? {} : { "--sheet-image-height": `${props.size.height}em` }),
  ...(tall.value ? { "--sheet-image-rendered-height": `${height.value}px` } : {}),
}));

useResizeObserver(root, () => {
  const node = root.value;
  const line = node?.parentElement;
  if (props.layout !== "inline" || node === null || line === null || line === undefined) {
    return;
  }
  const lineHeight = Number.parseFloat(getComputedStyle(line).lineHeight);
  height.value = node.offsetHeight;
  tall.value = Number.isFinite(lineHeight) && height.value > lineHeight / 2;
});

function reportLoad(loaded: boolean) {
  if (url.value !== undefined) {
    images.reportLoad(url.value, loaded);
  }
}
</script>

<template>
  <span
    ref="root"
    class="sheet-image"
    :class="[
      `sheet-image--${layout}`,
      {
        'sheet-image--sized': size?.width !== undefined || size?.height !== undefined,
        'sheet-image--tall': tall,
        'sheet-image--unavailable': isUnavailable,
      },
    ]"
    :style="style"
  >
    <img v-if="url" class="sheet-image__image" :src="url" :alt="description" @load="reportLoad(true)" @error="reportLoad(false)" />
    <span v-else class="sheet-image__placeholder" role="img" :aria-label="description">
      <IconImageOff v-if="isUnavailable" class="sheet-image__icon" />
    </span>
  </span>
</template>

<style lang="scss" scoped>
// An image in running text keeps its natural size (1 image pixel = 1 CSS pixel of the page), never wider than its text
// box, or takes the width and height of its options in em. It is an inline block without line boxes, so its bottom sits
// on the baseline. An image taller than half a line is aligned with the bottom of its line instead, padded up to the next
// half grid line: the line grows by whole half cells and the text after it stays on the grid.
.sheet-image {
  display: inline-block;
  max-width: 100%;
}

.sheet-image--tall {
  vertical-align: bottom;
  padding-block-start: calc(round(up, var(--sheet-image-rendered-height), calc(var(--cell-size) / 2)) - var(--sheet-image-rendered-height));
}

.sheet-image__image {
  display: block;
  max-width: 100%;
  width: var(--sheet-image-width, auto);
  height: var(--sheet-image-height, auto);
  object-fit: var(--sheet-image-fit);
}

.sheet-image__placeholder {
  display: grid;
  place-items: center;
  width: var(--sheet-image-width, 1em);
  height: var(--sheet-image-height, 1em);
  max-width: 100%;
}

.sheet-image--sized .sheet-image__placeholder {
  width: var(--sheet-image-width, var(--sheet-image-height));
  height: var(--sheet-image-height, var(--sheet-image-width));
}

.sheet-image--unavailable .sheet-image__placeholder {
  outline: var(--sheet-frame-width) dashed color-mix(in oklch, currentColor 50%, var(--sheet-paper));
  outline-offset: calc(-1 * var(--sheet-frame-width));
  color: color-mix(in oklch, currentColor 60%, var(--sheet-paper));
}

.sheet-image__icon {
  width: min(1em, 100%);
  height: min(1em, 100%);
}

// The image element fills its whole box.
.sheet-image--box {
  display: block;
  width: 100%;
  height: 100%;

  .sheet-image__image,
  .sheet-image__placeholder {
    width: 100%;
    height: 100%;
  }

  .sheet-image__icon {
    width: min(2em, 50%);
    height: min(2em, 50%);
  }
}
</style>
