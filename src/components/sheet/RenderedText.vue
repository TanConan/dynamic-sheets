<script lang="ts" setup>
import { computed } from "vue";

import PresentedValue from "@/components/sheet/PresentedValue.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { stringParts, type InlineControl, type RenderedPart, type Span, type StringPart, type Value, type ValueStyle } from "@/script";
import type { ImageSize } from "@/script/image-size";

const props = defineProps<{
  parts: readonly RenderedPart[];
  source: string;
  raw?: boolean;
  disabled?: boolean;
}>();

type Segment = { start: number } & (
  | { kind: "text" | "code" | "error"; text: string; title?: string }
  | {
      kind: "value";
      content: readonly StringPart[];
      control?: InlineControl;
      style?: ValueStyle;
      tag?: true;
      tooltip?: readonly StringPart[];
      imageSize?: ImageSize;
    }
);

const emit = defineEmits<{
  controlChange: [span: Span, value: Value];
  controlPreview: [span: Span, value: Value];
  controlCancel: [];
}>();

const errorMessage = useScriptErrorMessage();

const segments = computed(() =>
  props.parts.map((part): Segment => {
    const { start } = part.span;
    const source = props.source.slice(start, part.span.end);
    switch (part.kind) {
      case "text":
        return { start, kind: "text", text: props.raw ? source : part.text };
      case "value":
        if (props.raw) {
          return { start, kind: "code", text: source };
        }
        return {
          start,
          kind: "value",
          content: stringParts(part.value),
          control: part.control,
          style: part.style,
          tag: part.tag,
          tooltip: part.tooltip === undefined ? undefined : stringParts(part.tooltip),
          imageSize: part.imageSize,
        };
      case "error":
        return { start, kind: "error", text: props.raw ? source : "?", title: errorMessage(part.error) };
    }
  }),
);
</script>

<template>
  <span class="rendered-text">
    <template v-for="segment in segments" :key="segment.start">
      <template v-if="segment.kind === 'text'">{{ segment.text }}</template>
      <PresentedValue
        v-else-if="segment.kind === 'value'"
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
      <span v-else :class="[`rendered-text__${segment.kind}`, { 'rendered-text__error--raw': raw && segment.kind === 'error' }]" :title="segment.title">{{
        segment.text
      }}</span>
    </template>
  </span>
</template>

<style lang="scss" scoped>
// The marker of the element (its `background` style) behind all of its text.
.rendered-text {
  @include sheet-marker;
}

// Code in the running text is set in the monospace font. Its line metrics differ from those of the text font, so its own
// line box would sit a little higher or lower around the shared baseline and make the line taller than the grid line.
// With `line-height: 0` it adds nothing; the line height comes from the text around it (every line has its strut), and
// the highlight still covers the glyphs.
.rendered-text__code,
.rendered-text__error--raw {
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  line-height: 0;
}

.rendered-text__code {
  border-radius: 0.5mm;
  background: color-mix(in oklch, var(--sheet-primary) 12%, transparent);
  color: var(--sheet-primary);
}

.rendered-text__error {
  color: var(--color-danger);
  text-decoration: underline dotted;
  cursor: help;

  &--raw {
    text-decoration: underline wavy;
    text-decoration-skip-ink: none;
  }
}
</style>
