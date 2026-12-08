<script lang="ts" setup>
import PresentedValue from "@/components/sheet/PresentedValue.vue";
import SheetColorSwatch from "@/components/sheet/SheetColorSwatch.vue";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import { isPresentedPart, type StringPart } from "@/script";

defineProps<{
  parts: readonly StringPart[];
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
    />
    <SheetIcon v-else-if="part.tab === 'icon'" :icon-key="part.key" />
    <SheetColorSwatch v-else :color-key="part.key" />
  </template>
</template>
