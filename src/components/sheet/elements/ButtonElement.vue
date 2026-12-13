<script lang="ts" setup>
import { computed, useTemplateRef, watch } from "vue";

import RenderedText from "@/components/sheet/RenderedText.vue";
import { controlId } from "@/components/sheet/sheet-ids";
import type { ElementOfType } from "@/model/elements";
import { useButtonStore } from "@/stores/button-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: ElementOfType<"button">;
}>();

const SHAKE: Keyframe[] = [
  { transform: "translateX(0)" },
  { transform: "translateX(-0.6mm)" },
  { transform: "translateX(0.6mm)" },
  { transform: "translateX(-0.4mm)" },
  { transform: "translateX(0.4mm)" },
  { transform: "translateX(0)" },
];
const SHAKE_DURATION = 360;

const script = useScriptStore();
const buttons = useButtonStore();
const root = useTemplateRef("root");

const isDisabled = computed(() => script.isDisabled(props.element.id));

watch(
  () => buttons.shake,
  (shake) => {
    if (shake?.elementId === props.element.id && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.value?.animate(SHAKE, { duration: SHAKE_DURATION, easing: "ease-in-out" });
    }
  },
);
</script>

<template>
  <button :id="controlId(element.id)" ref="root" type="button" class="button-element" :disabled="isDisabled" data-control @click="buttons.press(element.id)">
    <span class="button-element__label">
      <RenderedText :parts="script.contentOf(element.id)" :source="element.label" />
    </span>
  </button>
</template>

<style lang="scss" scoped>
// A filled button in the fill color of the element (primary by default) with its contrast color as text. The label is
// centered and may wrap; it never overflows the button. The `background` style fills the button; it is no marker behind
// the label.
.button-element {
  --sheet-marker: initial;

  @include flex(row, center, center);
  width: 100%;
  height: 100%;
  padding: 0 1mm;
  overflow: clip;
  border-radius: 1mm;
  background: $sheet-fill;
  color: $sheet-on-fill;
  font: inherit;
  text-align: center;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: color-mix(in oklch, #{$sheet-fill} 88%, var(--sheet-ink));
  }

  &:active:not(:disabled) {
    background: color-mix(in oklch, #{$sheet-fill} 78%, var(--sheet-ink));
  }

  &:focus-visible {
    @include focus-ring(1px);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.button-element__label {
  min-width: 0;
}
</style>
