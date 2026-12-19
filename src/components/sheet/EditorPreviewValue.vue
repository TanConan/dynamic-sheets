<script lang="ts" setup>
import { computed } from "vue";

import PresentedValue from "@/components/sheet/PresentedValue.vue";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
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
  <PresentedValue :style-value="segment.style" :control="segment.control" :tag="segment.tag" :tooltip="segment.tooltip">
    <RenderedValue :parts="segment.content" :image-size="imageSize" />
  </PresentedValue>
</template>
