<script lang="ts" setup>
import SheetColorSwatch from "@/components/sheet/SheetColorSwatch.vue";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import { stringParts, type Value, type ValueStyle } from "@/script";

defineProps<{
  value: Value;
  valueStyle?: ValueStyle;
}>();
</script>

<template>
  <template v-for="(part, index) in stringParts(value)" :key="index">
    <template v-if="typeof part === 'string'">{{ part }}</template>
    <SheetIcon v-else-if="part.tab === 'icon'" :icon-key="part.key" />
    <SheetColorSwatch v-else :color-key="part.key" :fill-key="valueStyle?.color?.key" />
  </template>
</template>
