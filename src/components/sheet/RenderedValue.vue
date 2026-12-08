<script lang="ts" setup>
import PresentedValue from "@/components/sheet/PresentedValue.vue";
import SheetColorSwatch from "@/components/sheet/SheetColorSwatch.vue";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import SheetImage from "@/components/sheet/SheetImage.vue";
import { isPresentedPart, type StringPart } from "@/script";
import type { ImageSize } from "@/script/image-size";

defineProps<{
  parts: readonly StringPart[];
  imageSize?: ImageSize;
}>();
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <template v-if="typeof part === 'string'">{{ part }}</template>
    <PresentedValue
      v-else-if="isPresentedPart(part)"
      :content="part.content"
      :style-value="part.style"
      :control="part.control"
      :tag="part.tag"
      :tooltip="part.tooltip"
      :image-size="part.imageSize"
    />
    <SheetIcon v-else-if="part.tab === 'icon'" :icon-key="part.key" />
    <SheetImage v-else-if="part.tab === 'image'" :image-key="part.key" :size="imageSize" />
    <SheetColorSwatch v-else :color-key="part.key" />
  </template>
</template>
