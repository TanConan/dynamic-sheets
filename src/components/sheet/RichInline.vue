<script lang="ts" setup>
import PresentedValue from "@/components/sheet/PresentedValue.vue";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import type { RichNode } from "@/components/sheet/rendered-parts";
import SheetColorSwatch from "@/components/sheet/SheetColorSwatch.vue";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import SheetImage from "@/components/sheet/SheetImage.vue";
import { referenceLiteral, type Span } from "@/script";

defineProps<{
  nodes: readonly RichNode[];
  design?: boolean;
}>();

function sourceAttributes(source: Span | undefined) {
  return source === undefined ? {} : { "data-source-start": source.start, "data-source-end": source.end };
}
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <template v-if="node.kind === 'text'">
      <span v-if="node.source" v-bind="sourceAttributes(node.source)" data-source-text>{{ node.text }}</span>
      <template v-else>{{ node.text }}</template>
    </template>
    <PresentedValue
      v-else-if="node.kind === 'span'"
      v-bind="sourceAttributes(node.meta.kind === 'value' ? node.meta.source : undefined)"
      :class="{ 'rich-inline__value--design': design && node.meta.kind === 'value' && node.meta.source }"
      :style-value="node.style"
    >
      <RichInline :nodes="node.children" />
    </PresentedValue>
    <PresentedValue
      v-else-if="node.meta.kind === 'presented'"
      v-bind="sourceAttributes(node.meta.source)"
      :class="{ 'rich-inline__value--design': design && node.meta.source }"
      :style-value="node.meta.segment.style"
      :control="node.meta.segment.control"
      :tag="node.meta.segment.tag"
      :tooltip="node.meta.segment.tooltip"
    >
      <RenderedValue :parts="node.meta.segment.content" :image-size="node.meta.segment.imageSize" />
    </PresentedValue>
    <template v-else-if="node.meta.kind === 'reference'">
      <SheetIcon v-if="node.meta.reference.tab === 'icon'" :icon-key="node.meta.reference.key" />
      <SheetImage v-else-if="node.meta.reference.tab === 'image'" :image-key="node.meta.reference.key" :size="node.meta.imageSize" />
      <SheetColorSwatch v-else-if="node.meta.reference.tab === 'color'" :color-key="node.meta.reference.key" />
      <template v-else>{{ referenceLiteral(node.meta.reference) }}</template>
    </template>
    <span
      v-else-if="node.meta.kind === 'error'"
      class="rich-inline__error"
      :class="{ 'rich-inline__error--source': design }"
      v-bind="sourceAttributes(node.meta.source)"
      :title="node.meta.title"
      >{{ node.meta.text }}</span
    >
  </template>
</template>

<style lang="scss" scoped>
// In design mode a rendered expression is tinted, so a designer sees what is dynamic. The tint is an image, so it lies on
// top of the marker of the value.
.rich-inline__value--design {
  border-radius: 0.5mm;
  $tint: color-mix(in oklch, var(--sheet-primary) 12%, transparent);
  background-image: linear-gradient($tint, $tint);
}

.rich-inline__error {
  color: var(--color-danger);
  text-decoration: underline dotted;
  cursor: help;
}

// In design mode an erroneous expression shows its source, set in the monospace font. Its line metrics differ from those
// of the text font, so its own line box would sit a little higher or lower around the shared baseline and make the line
// taller than the grid line. With `line-height: 0` it adds nothing; the line height comes from the text around it.
.rich-inline__error--source {
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  line-height: 0;
  text-decoration: underline wavy;
  text-decoration-skip-ink: none;
}
</style>
