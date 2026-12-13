<script lang="ts" setup>
import { useResizeObserver } from "@vueuse/core";
import { computed, ref, useTemplateRef } from "vue";

import { DEFAULT_IMAGE_FIT, DEFAULT_IMAGE_VERTICAL_ALIGN, type ImageFit, type ImageSize } from "@/script/image-size";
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
const content = useTemplateRef("content");
const height = ref<number>();

const display = computed(() => images.displayOf(props.imageKey));
const url = computed(() => (display.value?.status === "ready" ? display.value.url : undefined));
const description = computed(() => images.descriptionOf(props.imageKey));
const isUnavailable = computed(() => display.value === undefined || display.value.status === "missing" || display.value.status === "broken");

const verticalAlign = computed(() => props.size?.verticalAlign ?? DEFAULT_IMAGE_VERTICAL_ALIGN);
const style = computed(() => ({
  "--sheet-image-fit": OBJECT_FITS[props.size?.fit ?? props.fit ?? DEFAULT_IMAGE_FIT],
  ...(props.size?.width === undefined ? {} : { "--sheet-image-width": `${props.size.width}em` }),
  ...(props.size?.height === undefined ? {} : { "--sheet-image-height": `${props.size.height}em` }),
  ...(props.layout === "inline" && height.value !== undefined ? { "--sheet-image-rendered-height": `${height.value}px` } : {}),
}));

useResizeObserver(content, () => {
  if (props.layout === "inline" && content.value !== null) {
    height.value = content.value.offsetHeight;
  }
});

function reportLoad(loaded: boolean) {
  if (url.value !== undefined) {
    images.reportLoad(url.value, loaded);
  }
}
</script>

<template>
  <span
    class="sheet-image"
    :class="[
      `sheet-image--${layout}`,
      {
        [`sheet-image--${verticalAlign}`]: layout === 'inline',
        'sheet-image--sized': size?.width !== undefined || size?.height !== undefined,
        'sheet-image--unavailable': isUnavailable,
      },
    ]"
    :style="style"
  >
    <img v-if="url" ref="content" class="sheet-image__image" :src="url" :alt="description" @load="reportLoad(true)" @error="reportLoad(false)" />
    <span v-else ref="content" class="sheet-image__placeholder" role="img" :aria-label="description">
      <IconImageOff v-if="isUnavailable" class="sheet-image__icon" />
    </span>
  </span>
</template>

<style lang="scss" scoped>
// An image in running text keeps its natural size (1 image pixel = 1 CSS pixel of the page), never wider than its text
// box, or takes the width and height of its options in em. Its box is at least one line high and grows to the next half
// grid line, so a taller image makes its line grow by whole half cells and the text after it stays on the grid. The
// `::before` is an empty line of the surrounding text (a strut): it sits at the top, center or bottom of the box with the
// image and gives the box its baseline, so the text of the line lines up with it and the line is exactly as high as the
// box.
.sheet-image--inline {
  display: inline-grid;
  max-width: 100%;
  min-height: round(up, var(--sheet-image-rendered-height, 0px), calc(var(--cell-size) / 2));

  &::before {
    content: "\200b" / "";
  }

  &::before,
  > * {
    grid-area: 1 / 1;
  }
}

.sheet-image--top {
  align-items: start;
}

.sheet-image--center {
  align-items: center;
}

.sheet-image--bottom {
  align-items: end;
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
