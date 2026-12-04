<script lang="ts" setup>
import { computed } from "vue";

import InlineControl from "@/components/sheet/InlineControl.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { InlineControl as Control, RenderedPart, Span, Value } from "@/script";

const props = defineProps<{
  parts: readonly RenderedPart[];
  source: string;
  raw?: boolean;
}>();

type Segment = { start: number } & ({ kind: "text" | "code" | "error"; text: string; title?: string } | { kind: "control"; control: Control });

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
        return part.control === undefined ? { start, kind: "text", text: part.text } : { start, kind: "control", control: part.control };
      case "error":
        return { start, kind: "error", text: props.raw ? source : "?", title: errorMessage(part.error) };
    }
  }),
);
</script>

<template>
  <template v-for="segment in segments" :key="segment.start">
    <template v-if="segment.kind === 'text'">{{ segment.text }}</template>
    <InlineControl
      v-else-if="segment.kind === 'control'"
      :control="segment.control"
      @change="(span, value) => emit('controlChange', span, value)"
      @preview="(span, value) => emit('controlPreview', span, value)"
      @cancel="emit('controlCancel')"
    />
    <span v-else :class="[`rendered-text__${segment.kind}`, { 'rendered-text__error--raw': raw && segment.kind === 'error' }]" :title="segment.title">{{
      segment.text
    }}</span>
  </template>
</template>

<style lang="scss" scoped>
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
