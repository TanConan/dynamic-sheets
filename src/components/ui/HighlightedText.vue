<script lang="ts" setup>
import { computed } from "vue";

import type { Span } from "@/script";

const props = defineProps<{
  text: string;
  highlights: readonly Span[];
}>();

const segments = computed(() => {
  const ranges = props.highlights
    .filter((span) => span.start >= 0 && span.end <= props.text.length && span.start < span.end)
    .toSorted((a, b) => a.start - b.start);
  const result: { text: string; highlighted: boolean }[] = [];
  let position = 0;
  for (const { start, end } of ranges) {
    if (start < position) {
      continue;
    }
    result.push({ text: props.text.slice(position, start), highlighted: false }, { text: props.text.slice(start, end), highlighted: true });
    position = end;
  }
  result.push({ text: props.text.slice(position), highlighted: false });
  return result.filter((segment) => segment.text !== "");
});
</script>

<template>
  <span class="highlighted-text">
    <template v-for="(segment, index) in segments" :key="index">
      <mark v-if="segment.highlighted" class="highlighted-text__mark">{{ segment.text }}</mark>
      <template v-else>{{ segment.text }}</template>
    </template>
  </span>
</template>

<style lang="scss" scoped>
// The same look as code in the sheet's design mode: the primary color on a light tint of it.
.highlighted-text__mark {
  border-radius: var(--radius-sm);
  background: color-mix(in oklch, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
}
</style>
