<script lang="ts" setup>
import { computed } from "vue";

import InlineControl from "@/components/sheet/InlineControl.vue";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import { styleProperties } from "@/components/sheet/sheet-style";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { InlineControl as Control, RenderedPart, Span, Value, ValueStyle } from "@/script";

const props = defineProps<{
  parts: readonly RenderedPart[];
  source: string;
  raw?: boolean;
}>();

type Segment = { start: number } & (
  { kind: "text" | "code" | "error"; text: string; title?: string } | { kind: "value"; value: Value; control?: Control; style?: ValueStyle }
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
        return { start, kind: "value", value: part.value, control: part.control, style: part.style };
      case "error":
        return { start, kind: "error", text: props.raw ? source : "?", title: errorMessage(part.error) };
    }
  }),
);
</script>

<template>
  <template v-for="segment in segments" :key="segment.start">
    <template v-if="segment.kind === 'text'">{{ segment.text }}</template>
    <span
      v-else-if="segment.kind === 'value'"
      class="rendered-text__value"
      :class="{ 'rendered-text__value--sized': segment.style?.fontSize !== undefined }"
      :style="segment.style === undefined ? undefined : styleProperties(segment.style)"
    >
      <InlineControl
        v-if="segment.control"
        :control="segment.control"
        @change="(span, value) => emit('controlChange', span, value)"
        @preview="(span, value) => emit('controlPreview', span, value)"
        @cancel="emit('controlCancel')"
      />
      <RenderedValue v-else :value="segment.value" :value-style="segment.style" />
    </span>
    <span v-else :class="[`rendered-text__${segment.kind}`, { 'rendered-text__error--raw': raw && segment.kind === 'error' }]" :title="segment.title">{{
      segment.text
    }}</span>
  </template>
</template>

<style lang="scss" scoped>
// A value with its own font size gets the line height of the sheet for that size (see SheetElement): its line grows to
// the next half grid line instead of overlapping the lines around it.
.rendered-text__value--sized {
  line-height: round(up, 1.25em, calc(var(--cell-size) / 2));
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
