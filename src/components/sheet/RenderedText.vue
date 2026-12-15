<script lang="ts" setup>
import { computed } from "vue";

import PresentedValue from "@/components/sheet/PresentedValue.vue";
import { presentedSegment, type PresentedSegment } from "@/components/sheet/rendered-parts";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { RenderedPart, Span, Value } from "@/script";

const props = defineProps<{
  parts: readonly RenderedPart[];
  source: string;
  design?: boolean;
  disabled?: boolean;
}>();

type Segment = { start: number; end: number } & ({ kind: "text" | "error"; text: string; title?: string } | ({ kind: "value" } & PresentedSegment));

const emit = defineEmits<{
  controlChange: [span: Span, value: Value];
  controlPreview: [span: Span, value: Value];
  controlCancel: [];
}>();

const errorMessage = useScriptErrorMessage();

const segments = computed(() =>
  props.parts.map((part): Segment => {
    const { start, end } = part.span;
    switch (part.kind) {
      case "text":
        return { start, end, kind: "text", text: part.text };
      case "value":
        return { start, end, kind: "value", ...presentedSegment(part) };
      case "error":
        return { start, end, kind: "error", text: props.design ? props.source.slice(start, part.span.end) : "?", title: errorMessage(part.error) };
    }
  }),
);
</script>

<template>
  <span class="rendered-text">
    <template v-for="segment in segments" :key="segment.start">
      <span v-if="segment.kind === 'text'" :data-source-start="segment.start" :data-source-end="segment.end" data-source-text>{{ segment.text }}</span>
      <PresentedValue
        v-else-if="segment.kind === 'value'"
        :data-source-start="segment.start"
        :data-source-end="segment.end"
        :class="{ 'rendered-text__value--design': design }"
        :content="segment.content"
        :style-value="segment.style"
        :control="segment.control"
        :tag="segment.tag"
        :tooltip="segment.tooltip"
        :image-size="segment.imageSize"
        :disabled="disabled"
        @control-change="(span, value) => emit('controlChange', span, value)"
        @control-preview="(span, value) => emit('controlPreview', span, value)"
        @control-cancel="emit('controlCancel')"
      />
      <span
        v-else
        class="rendered-text__error"
        :data-source-start="segment.start"
        :data-source-end="segment.end"
        :class="{ 'rendered-text__error--source': design }"
        :title="segment.title"
        >{{ segment.text }}</span
      >
    </template>
  </span>
</template>

<style lang="scss" scoped>
// The marker of the element (its `background` style) behind all of its text.
.rendered-text {
  @include sheet-marker;
}

// In design mode a rendered expression is tinted, so a designer sees what is dynamic. The tint is an image, so it lies on
// top of the marker of the value.
.rendered-text__value--design {
  border-radius: 0.5mm;
  $tint: color-mix(in oklch, var(--sheet-primary) 12%, transparent);
  background-image: linear-gradient($tint, $tint);
}

.rendered-text__error {
  color: var(--color-danger);
  text-decoration: underline dotted;
  cursor: help;
}

// In design mode an erroneous expression shows its source, set in the monospace font. Its line metrics differ from those
// of the text font, so its own line box would sit a little higher or lower around the shared baseline and make the line
// taller than the grid line. With `line-height: 0` it adds nothing; the line height comes from the text around it.
.rendered-text__error--source {
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  line-height: 0;
  text-decoration: underline wavy;
  text-decoration-skip-ink: none;
}
</style>
