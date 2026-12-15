<script lang="ts" setup>
import { computed } from "vue";

import PresentedValue from "@/components/sheet/PresentedValue.vue";
import type { PresentedSegment } from "@/components/sheet/rendered-parts";
import { provideStaticTags } from "@/components/sheet/tag-tooltips";
import { DEFAULT_IMAGE_FIT, DEFAULT_IMAGE_VERTICAL_ALIGN, type ImageSize } from "@/script/image-size";

const props = defineProps<{
  segment: PresentedSegment;
  compact?: boolean;
}>();

provideStaticTags();

const imageSize = computed((): ImageSize | undefined =>
  props.compact
    ? {
        height: 1,
        fit: props.segment.imageSize?.fit ?? DEFAULT_IMAGE_FIT,
        verticalAlign: props.segment.imageSize?.verticalAlign ?? DEFAULT_IMAGE_VERTICAL_ALIGN,
      }
    : props.segment.imageSize,
);
</script>

<template>
  <PresentedValue
    :content="segment.content"
    :style-value="segment.style"
    :control="segment.control"
    :tag="segment.tag"
    :tooltip="segment.tooltip"
    :image-size="imageSize"
  />
</template>
