<script lang="ts" setup>
import { computed } from "vue";

import { flowNodesOfRendered } from "@/components/sheet/rendered-parts";
import RichFlow from "@/components/sheet/RichFlow.vue";
import RichInline from "@/components/sheet/RichInline.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { layoutFlow, type RenderedPart } from "@/script";

const props = defineProps<{
  parts: readonly RenderedPart[];
  source: string;
  design?: boolean;
  blocks?: boolean;
}>();

const errorMessage = useScriptErrorMessage();

const nodes = computed(() =>
  flowNodesOfRendered(props.parts, (part) => ({
    text: props.design ? props.source.slice(part.span.start, part.span.end) : "?",
    title: errorMessage(part.error),
  })),
);

const flow = computed(() => (props.blocks ? layoutFlow(nodes.value) : undefined));
</script>

<template>
  <RichFlow v-if="flow" class="rendered-text rendered-text--blocks" :items="flow" :design="design" />
  <span v-else class="rendered-text"><RichInline :nodes="nodes" :design="design" /></span>
</template>

<style lang="scss" scoped>
// The marker of the element (its `background` style) behind all of its text. With blocks, every line paints it itself.
.rendered-text:not(.rendered-text--blocks) {
  @include sheet-marker;
}
</style>
